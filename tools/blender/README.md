# Dock production

Use Blender Kit 0.1.0-rc.1 and Blender 4.3.2. Set KIT to the absolute directory containing blender_kit.py. Run in a fresh output directory.

```sh
python tools/blender/dock.py "$KIT" "$KIT/out/dock"
blender -b "$KIT/out/dock/dock.blend" --python-exit-code 1 -P tools/blender/finish_dock.py
```

The kit builds 29 objects. The Blender pass saves editable source.blend before applying origins for the static loader. It renders dock.png and imports dock.glb into an empty scene. The model faces positive game Z. The five meter block is a prototype. Check the apron and warehouse faces before placing instances. The current game parser uses base color and ignores roughness and metallic channels.
