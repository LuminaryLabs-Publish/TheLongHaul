import {steeringLimit} from './road-response.mjs';
import {recoverSlide,advanceHitch} from "./physics-step.mjs";
import { clone, clamp, finite, normalizeAngle } from "./shared.mjs";
import { DEFAULT_TRUCK_DYNAMICS_PROFILE } from "./truck-dynamics-profile-kit.mjs";
import { LONG_HAUL_TRUCK_COLLIDER } from "./vehicle-collider.mjs";
import { createDriftState, prepareDrift, resolveDrift } from "./drift-behavior.mjs";
import { createTruckSpringMassState, advanceTruckSpringMass } from "./truck-spring-mass.mjs";
import { cargoDynamics, normalizeCargoLoad } from "./cargo-profiles.mjs";
import { createReactiveBodyState, advanceReactiveBody } from "./truck-reactive-body.mjs";
import { resolveTruckTireForces } from "./truck-tire-forces.mjs";

function cargoState(profile, value, previous = null) {
  const cargo = normalizeCargoLoad(value);
  const loadFactors = cargoDynamics(profile, cargo);
  const sameLoad = cargo && previous?.cargo?.profileId === cargo.profileId && previous.cargo.massKg === cargo.massKg;
  const boundedVector = (vector, bound = 1) => ({ x: clamp(finite(vector?.x), -bound, bound), z: clamp(finite(vector?.z), -bound, bound) });
  return {
    cargo,
    cargoMass: loadFactors.cargoMass,
    effectiveMass: loadFactors.effectiveMass,
    totalMass: loadFactors.effectiveMass,
    cargoShift: sameLoad ? clamp(finite(previous.loadShift?.x), -1, 1) : 0,
    loadFactors,
    loadShift: sameLoad ? boundedVector(previous.loadShift) : { x: 0, z: 0 },
    loadShiftVelocity: sameLoad ? boundedVector(previous.loadShiftVelocity, 4) : { x: 0, z: 0 },
    loadStress: sameLoad ? clamp(finite(previous.loadStress), 0, 1) : 0
  };
}

function resolveRoundaboutIslandContacts(position, velocity, heading, barriers) {
  if (!barriers?.length) return [];
  const forward = { x: Math.sin(heading), z: Math.cos(heading) };
  const right = { x: forward.z, z: -forward.x };
  const halfWidth = LONG_HAUL_TRUCK_COLLIDER.width * 0.5;
  const halfLength = LONG_HAUL_TRUCK_COLLIDER.length * 0.5;
  const offsetZ = LONG_HAUL_TRUCK_COLLIDER.offsetZ ?? 0;
  const contacts = [];

  for (const barrier of barriers) {
    const centerX = position.x + forward.x * offsetZ;
    const centerZ = position.z + forward.z * offsetZ;
    const dx = barrier.x - centerX;
    const dz = barrier.z - centerZ;
    const localX = dx * right.x + dz * right.z;
    const localZ = dx * forward.x + dz * forward.z;
    const nearestX = clamp(localX, -halfWidth, halfWidth);
    const nearestZ = clamp(localZ, -halfLength, halfLength);
    const fromIslandX = centerX + right.x * nearestX + forward.x * nearestZ - barrier.x;
    const fromIslandZ = centerZ + right.z * nearestX + forward.z * nearestZ - barrier.z;
    const distance = Math.hypot(fromIslandX, fromIslandZ);
    if (distance >= barrier.radius) continue;

    let normalX;
    let normalZ;
    let correction;
    if (distance > 1e-5) {
      normalX = fromIslandX / distance;
      normalZ = fromIslandZ / distance;
      correction = barrier.radius - distance + 1e-3;
    } else {
      // Recover deterministically if a teleport or restored save starts the truck
      // with the island center inside its footprint.
      const exits = [
        { distance: barrier.radius + halfWidth + localX, x: right.x, z: right.z },
        { distance: barrier.radius + halfWidth - localX, x: -right.x, z: -right.z },
        { distance: barrier.radius + halfLength + localZ, x: forward.x, z: forward.z },
        { distance: barrier.radius + halfLength - localZ, x: -forward.x, z: -forward.z }
      ].sort((a, b) => a.distance - b.distance);
      normalX = exits[0].x;
      normalZ = exits[0].z;
      correction = exits[0].distance + 1e-3;
    }

    position.x += normalX * correction;
    position.z += normalZ * correction;
    const inwardSpeed = velocity.x * normalX + velocity.z * normalZ;
    const impactSpeed = Math.max(0, -inwardSpeed);
    if (inwardSpeed < 0) {
      velocity.x -= normalX * inwardSpeed;
      velocity.z -= normalZ * inwardSpeed;
    }
    contacts.push({ id: barrier.id, impactSpeed });
  }
  return contacts;
}

export function createLongHaulMovementV2Kit(N, options = {}) {
  const TruckState = N.defineResource("long-haul.truck.state");
  const TruckInput = N.defineEvent("long-haul.truck.input.request");
  const TruckReset = N.defineEvent("long-haul.truck.reset.request");
  const TruckTeleport = N.defineEvent("long-haul.truck.teleport.request");
  const TruckImpulse = N.defineEvent("long-haul.truck.impulse.request");
  const DynamicsProfileState = options.dynamicsProfileResource ?? null;

  const initialTruck = (value = {}) => ({
    id: "long-haul-truck",
    position: { x: finite(value.x), y: finite(value.y), z: finite(value.z) },
    velocity: { x: 0, y: 0, z: 0 },
    heading: finite(value.heading),
    yawRate: 0,
    speed: 0,
    // Boost-only high-speed reserve; held throttle sustains earned momentum.
    boostCruiseSpeed: 0,
    longitudinalSpeed: 0,
    lateralSpeed: 0,
    driftAngle: 0,
    drift: createDriftState(),
    movementVersion: "v2",
    springMass: createTruckSpringMassState(),
    reactiveBody: createReactiveBodyState(),
    driveTraction: 1,
    contactLoads: {left: 0, right: 0, body: 0},
    weightTransfer: 0,
    cargoShift: 0,
    steeringDamage: 0,
    totalMass: DEFAULT_TRUCK_DYNAMICS_PROFILE.mass,
    steeringAngle: 0,
    wheelTravel: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    rollAngle: 0,
    rollVelocity: 0,
    rolloverExposure: 0,
    rolloverRisk: 0,
    wheelLiftLeft: 0,
    wheelLiftRight: 0,
    rollMode: "planted",
    tipped: false,
    grounded: true,
    groundHeight: finite(value.y)-DEFAULT_TRUCK_DYNAMICS_PROFILE.suspension.travel,
    contactShape: "sphere",
    contactRadius: DEFAULT_TRUCK_DYNAMICS_PROFILE.suspension.travel,
    groundNormal: { x: 0, y: 1, z: 0 },
    suspensionCompression: 0,
    suspensionVelocity: 0,
    airTime: 0,
    flightOrigin: null,
    flightPeakHeight: 0,
    supportVelocity: 0,
    landingSequence: 0,
    lastLanding: null,
    impactSequence: 0,
    lastImpact: null,
    acceleration: 0,
    surface: "road",
    roadClass: "",
    roadMaterial: "paved",
    surfaceGrip: 1,
    lastSafe: { x: finite(value.x), y: finite(value.y), z: finite(value.z), heading: finite(value.heading) },
    input: { throttle: 0, brake: 0, steer: 0, pitchControl: 0, handbrake: false, boost: false, rush: false, drift: false, steeringDamage: 0, barrierContacts: [] },
    roundaboutContacts: [],
    ...cargoState(DEFAULT_TRUCK_DYNAMICS_PROFILE, value.cargo),
    sequence: 0
  });

  const truckKit = N.defineDomainServiceKit({
    id: "long-haul-truck-movement-v2-kit",
    domain: "long-haul-truck",
    apiName: "longHaulTruck",
    services: ["road-vehicle", "drift", "ground-contact", "suspension", "air-control", "recovery-pose", "cargo-load"],
    stability: "game-stable",
    version: "5.0.0",
    resources: { TruckState },
    events: { TruckInput, TruckReset, TruckTeleport, TruckImpulse },
    systems: [{
      phase: "simulate",
      name: "longHaulTruckMovementV2System",
      system(world) {
        let state = world.getResource(TruckState);
        if (!state) return;
        const profile = DynamicsProfileState ? (world.getResource(DynamicsProfileState) ?? DEFAULT_TRUCK_DYNAMICS_PROFILE) : DEFAULT_TRUCK_DYNAMICS_PROFILE;

        for (const request of world.readEvents(TruckReset)) state = initialTruck(request);
        let teleportGround = null;
        for (const request of world.readEvents(TruckTeleport)) {
          const heading = finite(request.heading, state.heading);
          const speed = finite(request.speed, 0);
          state = {
            ...state,
            position: { x: finite(request.x, state.position.x), y: finite(request.y, state.position.y), z: finite(request.z, state.position.z) },
            velocity: { x: Math.sin(heading) * speed, y: finite(request.verticalSpeed), z: Math.cos(heading) * speed },
            heading,
            yawRate: 0,
            speed,
            boostCruiseSpeed: 0,
            longitudinalSpeed: speed,
            lateralSpeed: 0,
            driftAngle: 0,
            drift: createDriftState(state.drift, true),
            trailer:null,wheelSupport:null,springMass: createTruckSpringMassState(),
            reactiveBody: createReactiveBodyState(),
            driveTraction: 1,
            contactLoads: {left: 0, right: 0, body: 0},
            weightTransfer: 0,
            cargoShift: 0,
            steeringAngle: 0,
            rollAngle: 0,
            rollVelocity: 0,
            rolloverExposure: 0,
            rolloverRisk: 0,
            wheelLiftLeft: 0,
            wheelLiftRight: 0,
            rollMode: "planted",
            bodyRoll: 0,
            bodyPitch: 0,
            suspensionCompression: 0,
            suspensionVelocity: 0,
            airTime: 0,
            flightOrigin: request.grounded === false ? { x: finite(request.x, state.position.x), y: finite(request.y, state.position.y), z: finite(request.z, state.position.z) } : null,
            flightPeakHeight: 0,
            supportVelocity: 0,
            lastLanding: null,
            acceleration: 0,
            loadShift: { x: 0, z: 0 },
            loadShiftVelocity: { x: 0, z: 0 },
            loadStress: 0,
            input: { throttle: 0, brake: 0, steer: 0, pitchControl: 0, handbrake: false, boost: false, rush: false, drift: false, steeringDamage: 0, barrierContacts: [] },
            roundaboutContacts: [],
            tipped: false,
            grounded: request.grounded !== false && finite(request.verticalSpeed) <= 0.6,
            sequence: state.sequence + 1
          };
          if (Number.isFinite(request.groundHeight)) teleportGround = { height: request.groundHeight, normal: request.groundNormal, surface: request.surface, grip: request.surfaceGrip, roadClass: request.roadClass, roadMaterial: request.roadMaterial, barriers: request.barrierContacts };
        }
        for (const request of world.readEvents(TruckInput)) {
          state = {
            ...state,
            wheelSupport:request.wheelSupport??null,
            power:request.power??null,
            input: {
              throttle: clamp(finite(request.throttle), 0, 1),
              brake: clamp(finite(request.brake), 0, 1),
              steer: clamp(finite(request.steer), -1, 1),
              pitchControl: clamp(finite(request.pitchControl, finite(request.throttle) - finite(request.brake)), -1, 1),
              handbrake: Boolean(request.handbrake),
              drift: Boolean(request.drift),
              steeringDamage: clamp(finite(request.steeringDamage), -1, 1),
              boost: Boolean(request.boost),
              rush: Boolean(request.rush),
              barrierContacts: Array.isArray(request.barrierContacts) ? request.barrierContacts.map((barrier) => ({
                id: String(barrier.id ?? "roundabout-island"),
                x: finite(barrier.x),
                z: finite(barrier.z),
                radius: Math.max(0, finite(barrier.radius))
              })) : []
            },
            surface: String(request.surface ?? state.surface),
            roadClass: String(request.roadClass ?? state.roadClass),
            roadMaterial: String(request.roadMaterial ?? state.roadMaterial),
            surfaceGrip: clamp(finite(request.surfaceGrip, state.surfaceGrip), 0.12, 1.2),
            groundHeight: finite(request.groundHeight, state.groundHeight),
            groundNormal: {
              x: finite(request.groundNormal?.x, state.groundNormal.x),
              y: finite(request.groundNormal?.y, state.groundNormal.y),
              z: finite(request.groundNormal?.z, state.groundNormal.z)
            }
          };
        }
        if (teleportGround) state = { ...state, groundHeight: teleportGround.height, groundNormal: {
          x: finite(teleportGround.normal?.x), y: finite(teleportGround.normal?.y, 1), z: finite(teleportGround.normal?.z)
        }, surface: String(teleportGround.surface ?? state.surface), roadClass: String(teleportGround.roadClass ?? state.roadClass), roadMaterial: String(teleportGround.roadMaterial ?? state.roadMaterial), surfaceGrip: clamp(finite(teleportGround.grip, state.surfaceGrip), 0.12, 1.2),
          input: { throttle: 0, brake: 0, steer: 0, pitchControl: 0, handbrake: false, boost: false, rush: false, drift: false, steeringDamage: 0,
            barrierContacts: Array.isArray(teleportGround.barriers) ? teleportGround.barriers.map((barrier) => ({ id: String(barrier.id ?? "roundabout-island"), x: finite(barrier.x), z: finite(barrier.z), radius: Math.max(0, finite(barrier.radius)) })) : [] } };
        const load = cargoDynamics(profile, state.cargo);
        state = { ...state, cargoMass: load.cargoMass, effectiveMass: load.effectiveMass, loadFactors: load };
        for (const request of world.readEvents(TruckImpulse)) {
          const forward = { x: Math.sin(state.heading), z: Math.cos(state.heading) };
          const rollImpulse = finite(request.rollDelta) * load.momentumScale * load.rollScale;
          const launchImpulse = finite(request.y) * (request.kind === "launch" ? load.launchScale : load.momentumScale);
          const launch = launchImpulse > 0.6;
          const impactStrength = Math.hypot(finite(request.speedDelta), finite(request.x), finite(request.z)) + Math.abs(rollImpulse) * 4;
          const impact = request.kind !== "launch" && request.kind !== "pulse-drive" && impactStrength > 0.01;
          state = {
            ...state,
            velocity: {
              x: state.velocity.x + (forward.x * finite(request.speedDelta) + finite(request.x)) * load.momentumScale,
              y: clamp(state.velocity.y + launchImpulse, -40, 28),
              z: state.velocity.z + (forward.z * finite(request.speedDelta) + finite(request.z)) * load.momentumScale
            },
            heading: normalizeAngle(state.heading + finite(request.headingDelta) * load.yawScale),
            yawRate: state.yawRate + finite(request.yawDelta) * load.yawScale,
            trailer: state.trailer && request.hitchDelta ? {...state.trailer,rate:clamp(state.trailer.rate+finite(request.hitchDelta),-2,2)} : state.trailer,
            reactiveBody: { ...state.reactiveBody, angularVelocity: { ...state.reactiveBody.angularVelocity, z: clamp(state.reactiveBody.angularVelocity.z + (request.allowTip === false ? 0 : rollImpulse), -5, 5) } },
            grounded: launch ? false : state.grounded,
            flightOrigin: launch && state.grounded ? { ...state.position } : state.flightOrigin,
            flightPeakHeight: launch && state.grounded ? 0 : state.flightPeakHeight,
            airTime: launch && state.grounded ? 0 : state.airTime,
            // An impact/launch must not restore pre-collision boost speed.
            boostCruiseSpeed: impact || launch ? 0 : state.boostCruiseSpeed,
            impactSequence: state.impactSequence + (impact ? 1 : 0),
            lastImpact: impact ? { sequence: state.impactSequence + 1, strength: impactStrength, speed: Math.abs(state.speed), kind: String(request.kind ?? "impact"), effectiveMass: load.effectiveMass, energy: 0.5 * load.effectiveMass * impactStrength * impactStrength } : state.lastImpact,
            drift: impactStrength > 3 || launch ? createDriftState(state.drift, true) : state.drift,
            sequence: state.sequence + 1
          };
        }

        const sceneId=world.__longHaulScene;
        const frameDelta = clamp(sceneId&&sceneId!=="driving"?0:finite(world.__nexusClock?.delta), 0, 1 / 15);
        // Commands such as reset and teleport still apply while the scene is
        // stopped, but contact resolution must not move a paused truck.
        if (frameDelta <= 0) { world.setResource(TruckState, state); return; }
        const maximumSubstep = Math.max(1 / 240, finite(profile.air?.maximumSubstep, 1 / 120));
        const maximumSubsteps = Math.max(1, Math.floor(finite(profile.air?.maximumSubsteps, 8)));
        // At high closing speeds resolve axle forces at most 0.55 m apart.
        const distanceSteps=Math.ceil(Math.hypot(state.velocity.x,state.velocity.z)*frameDelta/.55);
        const steps = Math.min(Math.max(maximumSubsteps,24),Math.max(1,distanceSteps,Math.ceil(frameDelta/maximumSubstep)));
        const dt = steps > 0 ? frameDelta / steps : 0;
        const roundaboutContactImpacts = new Map();

        for (let step = 0; step < steps; step += 1) {
          const input = state.input;
          const forward = { x: Math.sin(state.heading), z: Math.cos(state.heading) };
          const right = { x: forward.z, z: -forward.x };
          let longitudinal = state.velocity.x * forward.x + state.velocity.z * forward.z;
          let lateral = state.velocity.x * right.x + state.velocity.z * right.z;
          // V2's single inertial mass owns the compliant lateral/longitudinal
          // response. The V1 cargo shift spring is not run a second time.
          let loadShift = { x: 0, z: 0 };
          let loadShiftVelocity = { x: 0, z: 0 };
          let loadStress = 0;
          const previousPlanarSpeed = Math.hypot(longitudinal, lateral);
          const totalMass = load.effectiveMass;
          const loadRatio = load.payloadFraction;
          const steeringDamage = input.steeringDamage;
          const damageMagnitude = Math.abs(steeringDamage);
          const driftProfile = profile.drift ?? DEFAULT_TRUCK_DYNAMICS_PROFILE.drift;
          let drift = prepareDrift(state.drift, input, {
            speed: previousPlanarSpeed, longitudinal, slipAngle: Math.atan2(lateral, Math.max(0.01, Math.abs(longitudinal))),
            grounded: state.grounded, tipped: state.driveTraction < 0.15
          }, dt);
          const surfaceKey = state.surface === "road" ? "road" : state.surface === "shoulder" ? "shoulder" : "offRoad";
          // Surface and grip limits are consumed by the two tire axles below;
          // no independent lateral damping or yaw-angle command is applied.
          const gripKey = surfaceKey !== 'road' ? surfaceKey
            : state.roadClass === 'paved-highway' ? 'highway'
            : state.roadMaterial !== 'paved' ? 'rough' : 'road';
          const power=state.power||{};
          const boostForce = input.rush
            ? clamp(finite(profile.boost?.rushForceMultiplier, 3.8) + Math.max(0, finite(profile.boost?.forceMultiplier, 1.65) - 1.65), 1, 6)
            : input.boost ? clamp(finite(profile.boost?.forceMultiplier, 1.65), 1, 4) : 1;
          const normalMaximum = finite(profile.maximumForwardSpeed, 34)
            * (power.loose||state.surface === "road" ? 1 : state.surface === "shoulder" ? 0.86 : 0.66);
          // Reference speed sets gearing and steering response only.
          const boosting=input.boost||input.rush;
          const maximumReverse = finite(profile.maximumReverseSpeed, 10);

          const traction = state.grounded ? clamp(finite(state.driveTraction, 1), 0, 1) : 0;
          const effectiveThrottle = input.throttle * traction;
          const effectiveBrake = Math.max(input.brake, drift.active && input.drift ? (state.wheelSupport?.035:.24) : 0) * traction;
          const ratio=Math.abs(longitudinal)/Math.max(1,normalMaximum);
          const torqueCurve=boosting?.43+.57/(1+.55*ratio):1/(1+.48*ratio);
          const beforeDrive=longitudinal;
          if (effectiveThrottle > 0) {
            if (longitudinal < -0.2) longitudinal = Math.min(0, longitudinal + finite(profile.brakeForce, 17) * load.brakeScale * input.throttle * dt);
            else longitudinal += finite(profile.engineAcceleration, 6.1) * load.forceScale * torqueCurve * boostForce * clamp(finite(power.force,1),1,5) * (state.surfaceGrip+(power.driveBias||0)) * effectiveThrottle * dt;
          }
          if (effectiveBrake > 0) {
            if (longitudinal > 0.45) longitudinal = Math.max(0, longitudinal - finite(profile.brakeForce, 9.4) * load.brakeScale * clamp(finite(power.brake,1),1,1.5) * effectiveBrake * dt);
            else if (!input.drift) longitudinal -= finite(profile.reverseAcceleration, 2.6) * load.forceScale * state.surfaceGrip * effectiveBrake * dt;
          }
          if (state.grounded && !effectiveThrottle && !effectiveBrake) {
            const resistance = (power.resistance??finite(profile.rollingResistance?.[surfaceKey], 0.48)) * dt;
            longitudinal = Math.abs(longitudinal) <= resistance ? 0 : longitudinal - Math.sign(longitudinal) * resistance;
          }
          if (state.grounded) {
            // Arcade overdrive compensates rising wind resistance while engaged.
            // Once released, full drag resumes without resetting momentum.
            const drag=longitudinal*Math.abs(longitudinal)*finite(profile.aerodynamicDrag,.00085)/load.massRatio;
            const compensation=boosting&&effectiveThrottle>0&&longitudinal>0?1/(2.4+drag/2):1;
            longitudinal-=drag*compensation*clamp(finite(power.drag,1),.1,1)*dt;
            const forwardGrade = -(state.groundNormal.x * forward.x + state.groundNormal.z * forward.z) / Math.max(0.25, state.groundNormal.y);
            // Gravity is mass-independent; the heavier load's reduced available
            // traction above is what makes hills harder to climb.
            const gradeForce = load.effectiveMass * 9.81 * clamp(forwardGrade, -0.32, 0.32);
            longitudinal -= gradeForce / load.effectiveMass * dt;
            if (input.handbrake) longitudinal *= Math.exp(-0.85 * load.brakeScale * dt);
            // Sliding dissipates motion before the bounded reserve recovers any.
            if (drift.active) longitudinal *= Math.exp(-(input.drift&&state.wheelSupport?.043:.3) * dt);
          }
          if(state.grounded)longitudinal=Math.max(-maximumReverse,longitudinal);
          const speedRatio = clamp(Math.abs(longitudinal) / Math.max(1, finite(profile.maximumForwardSpeed, 38)), 0, 1);
          const steering = profile.steering ?? DEFAULT_TRUCK_DYNAMICS_PROFILE.steering;
          // Damage produces a stable, bounded pull and weaker steering. A full
          // opposing input always retains enough authority to correct it.
          const steerIntent = clamp(input.steer * (1 - damageMagnitude * 0.26) + steeringDamage * 0.16 * clamp(previousPlanarSpeed / 5, 0, 1), -1, 1);
          // Steering turns the visible front wheels irrespective of grip. Tire
          // contact forces, not steering or a target yaw rate, turn the truck.
          // Beyond normal top speed, the truck has a wider turn radius.
          // Tires still decide yaw/slip; this is not an artificial camera turn.
          const overspeed = Math.max(0, Math.abs(longitudinal) / Math.max(1, normalMaximum) - 1);
          const highSpeedAuthority = Math.max(0.5, 1 - 0.5 * overspeed);
          // Extra precision around centre at highway speed. Full lock remains available.
          const wheelInput=steerIntent*(1-.26*speedRatio*(1-Math.abs(steerIntent)));
          const authority=drift.active?1.38:1+.12*(1-speedRatio);
          const targetSteer = power.loose ? wheelInput*steeringLimit(longitudinal)*power.lock*clamp(finite(power.steer,1),.62,1.8)*(input.brake?.12+1:1)*highSpeedAuthority : wheelInput * clamp(finite(power.steer,1),.62,1.8) * authority * highSpeedAuthority * (finite(steering.lowSpeedAngle, 0.6)
            + (finite(steering.highSpeedAngle, 0.155) - finite(steering.lowSpeedAngle, 0.6)) * speedRatio);
          const steeringAngle = state.steeringAngle + (targetSteer - state.steeringAngle)
            * (1 - Math.exp(-finite(steering.response, 11) * (power.loose?1.35:1) * (targetSteer*state.steeringAngle<=0?1.62*finite(power.reversal,1):1) * dt));
          const tire = resolveTruckTireForces({
            longitudinal, lateral, yawRate: state.yawRate, steeringAngle
          }, load, profile, {
            grounded: state.grounded, traction: state.driveTraction,
            surfaceGrip: state.surfaceGrip, gripKey, wheels:state.wheelSupport,
            driveAcceleration:state.wheelSupport?(longitudinal-beforeDrive)/dt:0,
            springDisplacementZ: state.springMass?.displacement?.z,
            driftActive: drift.active, handbrake: input.handbrake
          });
          longitudinal += tire.forwardAcceleration * dt;
          lateral += tire.lateralAcceleration * dt;
          // This legacy checkpoint field now reports thrust only. No speed floor.
          const boostCruiseSpeed=boosting?Math.max(0,longitudinal):0;
          // A locked rear axle can break away. Countersteering reduces the
          // spin torque while the velocity vector continues along its path.
          const slip=Math.abs(lateral)/Math.max(4,previousPlanarSpeed);
          const lock=input.handbrake?1:drift.active?.47:0;
          const breakaway=state.grounded?clamp((slip-.12)*3+lock*.46,0,1)
            *clamp((previousPlanarSpeed-12)/13,0,1):0;
          const spin=breakaway*(1+.35*loadRatio)*(1.6-.6*state.surfaceGrip)
            *(steerIntent*3.1-Math.sign(lateral)*lock*1.4);
          // At full slip both axles saturate and cancel their yaw moments.
          // Ease the nose back into the velocity vector as the driver
          // lets the wheel centre. Drift reduces the assist. Handbrake or lost grip disables it.
          const align=tire.traction*(1-lock)*(1-Math.abs(steerIntent))*
            clamp((longitudinal-8)/12,0,1)*clamp(state.surfaceGrip,0,1);
          const slipAngle=Math.atan2(lateral,Math.max(1,longitudinal));
          const restoring=align*clamp(6*slipAngle-3.6*state.yawRate,-1.8,1.8);
          const yawLimit=state.wheelSupport&&input.drift&&drift.active?clamp(8.4/Math.max(1,previousPlanarSpeed),.16,.75):3;
          const yawRate=clamp(state.yawRate+(tire.yawAcceleration+spin+restoring-(power.assist||0)*state.yawRate*1.6)*dt,-yawLimit,yawLimit);
          const heading = normalizeAngle(state.heading + yawRate * dt);
          const nextForward = { x: Math.sin(heading), z: Math.cos(heading) };
          const nextRight = { x: nextForward.z, z: -nextForward.x };
          // A turn changes the body orientation before tires redirect its mass.
          // Reprojecting preserves real slip; the handbrake lowers its damping.
          const yawStep = yawRate * dt;
          let turnLongitudinal = longitudinal * Math.cos(yawStep) + lateral * Math.sin(yawStep);
          let turnLateral = lateral * Math.cos(yawStep) - longitudinal * Math.sin(yawStep);
          let velocity;
          if(state.wheelSupport && state.grounded && drift.active && input.drift && !input.handbrake && turnLongitudinal>5.5){
            // Rotate the planar momentum vector through a limited angle. During
            // reversals it crosses zero slip before the opposite slide develops.
            const magnitude=Math.hypot(turnLongitudinal,turnLateral);
            const slip=Math.atan2(turnLateral,turnLongitudinal);
            const aim=-steerIntent*clamp(magnitude*.008,.09,.25);
            const rate=(.48+.12*finite(power.reversal,1))/(1+.32*loadRatio);
            const delta=clamp((aim-slip)*(1-Math.exp(-dt*4.7)),-rate*dt,rate*dt);
            turnLongitudinal=magnitude*Math.cos(slip+delta);
            turnLateral=magnitude*Math.sin(slip+delta);
          }
          if(state.grounded && (!input.drift||!state.wheelSupport) && !input.handbrake && (power.assist>0 || drift.releaseGrace>0 || drift.phase==="released" || drift.phase==="countersteer")){
            [turnLongitudinal,turnLateral]=recoverSlide(turnLongitudinal,turnLateral,dt,state.surfaceGrip+(power.assist||0)*.34,1+loadRatio);
          }
          if (state.grounded) {
            velocity = { x: nextForward.x * turnLongitudinal + nextRight.x * turnLateral, y: state.velocity.y, z: nextForward.z * turnLongitudinal + nextRight.z * turnLateral };
            const release = resolveDrift(drift, {
              previousSpeed: previousPlanarSpeed, speed: Math.hypot(turnLongitudinal, turnLateral),swing:state.wheelSupport&&input.drift,
              longitudinal: turnLongitudinal, slipAngle: Math.atan2(turnLateral, Math.max(0.01, Math.abs(turnLongitudinal)))
            }, dt, power.retention?{...driftProfile,reserveEfficiency:.72+power.retention,perfect:power.perfect}:driftProfile);
            drift = release.drift;
            if (release.released) {
              // Preserve momentum direction. Tire friction, not a drift event,
              // must gradually realign velocity with the chassis heading.
              const currentSpeed = Math.hypot(velocity.x, velocity.z);
              const scale = release.speed / Math.max(0.001, currentSpeed);
              velocity.x *= scale;
              velocity.z *= scale;
            }
          } else {
            // Air control bends the flight slightly, without road traction,
            // unlimited midair acceleration or snapping velocity to the nose.
            const airTurn = yawStep * finite(power.air,1) * clamp(finite(profile.air?.velocitySteering, 0.18), 0, 0.5) * load.airControlScale;
            const drag = Math.exp(-Math.max(0, finite(profile.air?.drag, 0.025)) * load.massRatio * dt);
            velocity = { x: (state.velocity.x * Math.cos(airTurn) + state.velocity.z * Math.sin(airTurn)) * drag, y: state.velocity.y, z: (state.velocity.z * Math.cos(airTurn) - state.velocity.x * Math.sin(airTurn)) * drag };
          }

          const suspension = profile.suspension ?? DEFAULT_TRUCK_DYNAMICS_PROFILE.suspension;
          const contactRadius=finite(suspension.travel,.92);
          const targetRideHeight = state.groundHeight + contactRadius;
          const groundGap = state.position.y - targetRideHeight;
          let grounded = state.grounded && groundGap <= 0.24 && velocity.y <= 0.6;
          let suspensionCompression = state.suspensionCompression;
          let suspensionVelocity = state.suspensionVelocity;
          let positionY = state.position.y;
          let airTime = state.airTime;
          let flightOrigin = state.flightOrigin;
          let flightPeakHeight = state.flightPeakHeight;
          let landingSequence = state.landingSequence;
          let lastLanding = state.lastLanding;
          let supportVelocity = state.supportVelocity;
          const climbRate=clamp(-(state.groundNormal.x * velocity.x + state.groundNormal.z * velocity.z) / Math.max(0.25, state.groundNormal.y), -8, 12);
          // Convex off-road crests release the suspension. Pay for lift from
          // planar motion so repeated crests cannot manufacture kinetic energy.
          if(grounded&&power.loose&&longitudinal>12&&supportVelocity>3&&supportVelocity-climbRate>2.5){
            const planar=Math.hypot(velocity.x,velocity.z);
            const ratio=Math.sqrt(Math.max(0,1-(supportVelocity/planar)**2));
            velocity.x*=ratio;velocity.z*=ratio;grounded=false;
          }
          if (grounded) {
            positionY = targetRideHeight;
            velocity.y = 0;
            airTime = 0;
            flightOrigin = null;
            supportVelocity = climbRate;
          } else {
            if (!flightOrigin) { flightOrigin = { ...state.position }; flightPeakHeight = 0; }
            if (state.grounded) velocity.y = Math.max(velocity.y, supportVelocity);
            airTime += dt;
            velocity.y -= finite(profile.air?.gravity, 11.5) * dt;
            positionY += velocity.y * dt;
            flightPeakHeight = Math.max(flightPeakHeight, positionY - flightOrigin.y);
            if (positionY <= targetRideHeight && velocity.y <= 0) {
              const impactSpeed = -velocity.y;
              // Absorb energy in the suspension without generating another flight.
              if (airTime >= 0.25 && impactSpeed > 2) {
                landingSequence += 1;
                lastLanding = { sequence: landingSequence, airTime, impactSpeed, distance: Math.hypot(state.position.x - flightOrigin.x, state.position.z - flightOrigin.z), height: flightPeakHeight, effectiveMass: load.effectiveMass, energy: 0.5 * load.effectiveMass * impactSpeed * impactSpeed, loadStress };
              }
              suspensionCompression = Math.max(suspensionCompression, Math.min(1, load.staticCompression + impactSpeed * 0.065 / Math.sqrt(load.massRatio)));
              suspensionVelocity = 0;
              positionY = targetRideHeight;
              velocity.y = 0;
              grounded = true;
              airTime = 0; flightOrigin = null; flightPeakHeight = 0; supportVelocity = 0;
            }
          }
          // A damped visual spring is integrated once. The contact sphere does
          // not inherit body lean or accumulate artificial suspension energy.
          const damping = (suspensionVelocity >= 0 ? finite(suspension.compressionDamping, 8.5) : finite(suspension.extensionDamping, 6.4)) * load.dampingScale;
          const targetCompression = grounded ? load.staticCompression : 0;
          const stiffness=finite(suspension.spring,22)*load.springScale*(power.loose?1+.65*Math.max(0,suspensionCompression)**2:1);
          const critical=2*Math.sqrt(Math.max(0,stiffness));
          suspensionVelocity += ((targetCompression-suspensionCompression)*stiffness-suspensionVelocity*Math.max(critical,damping))*dt;
          suspensionCompression = clamp(suspensionCompression + suspensionVelocity * dt, -0.4, 1);

          const position = {
            x: state.position.x + velocity.x * dt,
            y: positionY,
            z: state.position.z + velocity.z * dt
          };
          const islandContacts = position.y - targetRideHeight <= 2 ? resolveRoundaboutIslandContacts(position, velocity, heading, input.barrierContacts) : [];
          for (const contact of islandContacts) {
            const previous = roundaboutContactImpacts.get(contact.id) ?? 0;
            if (!roundaboutContactImpacts.has(contact.id) || contact.impactSpeed > previous) roundaboutContactImpacts.set(contact.id, contact.impactSpeed);
          }
          longitudinal = velocity.x * nextForward.x + velocity.z * nextForward.z;
          lateral = velocity.x * nextRight.x + velocity.z * nextRight.z;
          // Ground contact supports the sphere centre. Render lean never changes this radius.
          if(position.y<targetRideHeight){position.y=targetRideHeight;velocity.y=Math.max(0,velocity.y);grounded=true;airTime=0}
          const driftAngle = Math.atan2(lateral, Math.max(0.01, Math.abs(longitudinal)));
          // Project the actual change in world velocity into the truck frame.
          // No steering-sign / drift-mode command is fed to the spring: a drift
          // changes lean only through tire traction and resulting acceleration.
          const localAcceleration = {
            x: clamp(((velocity.x - state.velocity.x) * nextRight.x + (velocity.z - state.velocity.z) * nextRight.z) / dt, -35, 35),
            y: clamp((velocity.y - state.velocity.y) / dt, -25, 25),
            z: clamp(((velocity.x - state.velocity.x) * nextForward.x + (velocity.z - state.velocity.z) * nextForward.z) / dt, -35, 35)
          };
          const spring = advanceTruckSpringMass(state.springMass, grounded ? localAcceleration : { x: 0, y: localAcceleration.y, z: 0 }, load, dt, profile.springMass);
          const sprungBalance = advanceReactiveBody(state.reactiveBody, spring, localAcceleration, load, profile, dt, grounded,state.wheelSupport);
          const { body: nextBody, ...bodyTelemetry } = sprungBalance;
          const { tipped, rollAngle, rollVelocity } = bodyTelemetry;
          if (sprungBalance.driveTraction < 0.15) drift = createDriftState(drift, true);
          const acceleration = clamp((longitudinal - state.longitudinalSpeed) / dt, -40, 40);
          // Preserve the existing cargo telemetry contract without inventing a
          // second moving-mass spring for unsecured freight.
          const shiftStrength = Math.max(0, finite(load.shiftStrength))*finite(power.loadLock,1);
          loadShift = { x: clamp(spring.displacement.x * 3 * shiftStrength, -shiftStrength, shiftStrength),
            z: clamp(spring.displacement.z * 3 * shiftStrength, -shiftStrength, shiftStrength) };
          loadShiftVelocity = { x: spring.velocity.x * shiftStrength, z: spring.velocity.z * shiftStrength };
          loadStress = clamp((Math.abs(loadShift.x) * 0.8 + Math.abs(loadShift.z) * 0.6 - 0.3) / 0.7, 0, 1);
          let trailer=null;
          if(state.wheelSupport && load.payloadFraction>0 && N.solveCoupled){
            trailer=advanceHitch(N.solveCoupled,{heading,position,speed:longitudinal,stability:state.power?.hitch},state.trailer,dt);
          }
          const weightTransfer = clamp(spring.displacement.z * 2, -0.6, 1);
          const cargoShift = loadShift.x;
          const safe = grounded && !tipped && Math.abs(rollAngle) < 0.48 && state.surface === "road" && Math.abs(lateral) < 4 && roundaboutContactImpacts.size === 0
            ? { x: position.x, y: position.y, z: position.z, heading }
            : state.lastSafe;

          state = {
            ...state,
            ...bodyTelemetry,
            trailer,
            springMass: { displacement: spring.displacement, velocity: spring.velocity },
            reactiveBody: nextBody,
            movementVersion: "v2",
            position,
            velocity,
            roundaboutContacts: [...roundaboutContactImpacts].map(([id, impactSpeed]) => ({ id, impactSpeed })),
            heading,
            yawRate,
            speed: longitudinal,
            boostCruiseSpeed: roundaboutContactImpacts.size ? 0 : boostCruiseSpeed,
            longitudinalSpeed: longitudinal,
            lateralSpeed: lateral,
            breakaway,
            driftAngle,
            drift,
            weightTransfer,
            cargoShift,
            steeringDamage,
            totalMass,
            steeringAngle,
            wheelTravel: state.wheelTravel + longitudinal * dt,
            bodyRoll: rollAngle,
            bodyPitch: grounded?sprungBalance.bodyPitch:clamp(state.bodyPitch+dt*(input.pitchControl*finite(power.pitch)-state.bodyPitch*.36),-.52,.52),
            rollAngle,
            rollVelocity,
            tipped,
            grounded,
            contactRadius,
            suspensionCompression,
            suspensionVelocity,
            loadShift,
            loadShiftVelocity,
            loadStress,
            airTime,
            flightOrigin,
            flightPeakHeight,
            supportVelocity,
            landingSequence,
            lastLanding,
            acceleration,
            lastSafe: safe,
            sequence: state.sequence + 1
          };
        }
        world.setResource(TruckState, state);
      }
    }],
    initWorld({ world }) { world.setResource(TruckState, initialTruck()); },
    createApi({ world }) {
      const get = () => clone(world.getResource(TruckState));
      const getProfile = () => DynamicsProfileState ? (world.getResource(DynamicsProfileState) ?? DEFAULT_TRUCK_DYNAMICS_PROFILE) : DEFAULT_TRUCK_DYNAMICS_PROFILE;
      return {
        getState: get,
        input(value = {}) { world.emit(TruckInput, clone(value)); return get(); },
        reset(value = {}) { world.emit(TruckReset, clone(value)); return get(); },
        teleport(value = {}) { world.emit(TruckTeleport, clone(value)); return get(); },
        impulse(value = {}) { world.emit(TruckImpulse, clone(value)); return get(); },
        setCargo(value = null) {
          const current = world.getResource(TruckState);
          // Drive-through loading changes force/inertia immediately. There is
          // deliberately no reset, teleport, speed cap or momentum rewrite.
          world.setResource(TruckState, { ...current, ...cargoState(getProfile(), value, current) });
          return get();
        },
        snapshot: get,
        loadSnapshot(snapshot = {}) {
          const initial = initialTruck(), saved = clone(snapshot);
          world.setResource(TruckState, { ...initial, ...saved,
            position: { ...initial.position, ...saved.position }, velocity: { ...initial.velocity, ...saved.velocity },
            input: { ...initial.input, ...saved.input }, groundNormal: { ...initial.groundNormal, ...saved.groundNormal },
            lastSafe: { ...initial.lastSafe, ...saved.lastSafe },
            ...cargoState(getProfile(), saved.cargo, saved),
            springMass: createTruckSpringMassState(saved.springMass),
            reactiveBody: createReactiveBodyState(saved.reactiveBody, cargoDynamics(getProfile(), saved.cargo).centerOfMassHeight)
          });
          return get();
        }
      };
    }
  });

  return Object.freeze({ kit: truckKit, resources: Object.freeze({ TruckState }) });
}
