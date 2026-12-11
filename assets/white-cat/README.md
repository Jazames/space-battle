# White Cat — animated concept model

Latest design: cargo bay diameter is **2× the original model**, with unchanged cargo height and main hull. Six chemical engines surround a small shielded fusion exhaust port with no bell.

The six chemical engines are raised into a shallow hollow aft skirt, concealing their upper machinery while leaving the bell mouths exposed. The fusion port and jet retain their previous geometry and position.

Exterior detailing includes five EVA ladder routes, forward-deck handholds, tether anchors, capped fuel/oxidizer/coolant/RCS service connections, and crew/service hatches. The eight attitude-control pods and their 24 nozzles now have a lower profile; exhaust emitters follow the compact nozzle positions.

## Deliverables

- **White Cat.blend** — editable master model with named collections, articulated parts, cameras, materials, and animation.
- **White Cat.glb** — portable model with one synchronized systems-demonstration animation. Exhaust materials are simplified for real-time viewers.
- **White Cat - animated demonstration.mp4** — 20-second rendered demonstration, 960 × 800, 12 fps.
- PNG renders show the closed ship, open doors, internal crane, railgun/sensors, engine cluster, chemical thrust, and thin fusion jet.
- **validation.json** — checked geometry and animation dimensions.

## Railgun and structural revision

The gun has two banks of eight large copper-wound electromagnets, full-length coolant supply/return circuits, two elevation hydraulics and a yaw hydraulic. Its reinforced cantilever mount clears the cargo hull throughout the demonstrated aiming motion. A dedicated camera close-up shows the gun hardware in the animation.

Most of the ship frame sits behind inset white panels: recessed longitudinal I-sections and ring frames, internal cargo columns and door stiffeners, with external load-transfer girders at the cargo junction and recoil braces at the railgun track.

## Animation

Open the Blender file and press Space over the timeline to play frames 1–240. Camera markers switch between the whole ship, open cargo bay, railgun/sensors, and propulsion.

The model includes a 200° railgun track opposite the cargo doors, an independently pivoting gun, two articulated multi-aperture telescope clusters, two lidar stations, opening cargo doors, a rotating overhead gantry, a traveling carriage, a jointed hydraulic arm and electromagnet, cold-gas jets, six chemical exhausts, and a thin fusion column. The crane remains inside the bay throughout its motion.

## Design dimensions

Provisional modeling units are meters: main hull diameter 4.1; cargo diameter 16; cargo height approximately 6.8. These are concept proportions rather than dimensions established by the novel. Forward is +Z; cargo doors face -Y. The central fusion shield is 1.46 across, with a 0.26 bore and a 0.09-wide rendered jet.

The chemical bell profile and compact upper plumbing use this SpaceX-credited Raptor 3 photograph as a visual reference, not as an engineering specification:
https://www.metal-am.com/wp-content/uploads/sites/4/2024/08/GUEhHSYbMAA8HAy-1024x683.jpeg

Procedural construction scripts, render frames and production logs are retained under .work/white-cat-production for further revisions. The Blender file is the editable source of truth for this delivered version.




