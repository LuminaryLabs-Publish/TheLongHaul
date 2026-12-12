# Dock production

Use Blender Kit 0.1.0-rc.1 and Blender 4.3.2. Set KIT to the absolute directory containing blender_kit.py. Run in a fresh output directory.

```sh
python tools/blender/dock.py "$KIT" "$KIT/out/dock"
blender -b "$KIT/out/dock/dock.blend" --python-exit-code 1 -P tools/blender/finish_dock.py
```

The kit builds 40 objects. The Blender pass saves editable source.blend before applying origins for the static loader. It renders dock.png and imports dock.glb into an empty scene. The model faces positive game Z. The five meter source is fitted to the open warehouse bay at local X -90.7. Run blender -b -P tools/blender/yard_review.py from the repo root for an offline placement check. The current game parser uses base color and ignores roughness and metallic channels.

## Hero reference

Run these from the repository root with a separate output folder.

```sh
mkdir -p ../review
node tools/blender/truck_reference.mjs > ../review/truck.json
script="$PWD/tools/blender/truck_reference.py"
(cd ../review && blender -b --python-exit-code 1 -P "$script")
```

The snapshot expands instance transforms with linked mesh data, converts Y up to Z up and marks all six wheel centers. Use it for fit and proportion checks. Blender diffuse materials approximate the illustrated game palette. This is an ungrounded static reference, not gameplay footage.

## Terminal lighting study

From the repository root, run the following after the truck reference pass.

```sh
blender -b --python-exit-code 1 -P tools/blender/terminal_study.py -- ../review/truck.blend
```

The editable terminal-study.blend and PNG are placed next to the reference.
The truck is staged for lighting review at a measured bay. Its location is not
a new spawn, and the Cycles lighting does not represent browser rendering.
