# Lonestar Security • Slate C

## In the game

Select **Lonestar Security** for either ship in Single player scenarios, or choose it as your own multiplayer ship. Both clients need a build that includes the fleet ID `Lonestar`. Older builds will fall back to White Cat for an unknown ID.

Lonestar is the security patrol vessel of Special Task Group Four. Its identifying features are the long slate cylinder, raised stacks of square armor, three ring bands, the gold Texas insignia and the paired side blisters. The badge sits just forward of the blue lens on each side. The longitudinal contact silhouette has a narrow nose and three raised rings.

This release uses the existing 160-unit display length, shared flight model, crew limits, collision representation, and base combat mechanics. Automatic point defense intercepts missiles and slow projectiles within 1 km. Railgun fire bypasses it. Ablative armor reduces moderate fragmentation to fine for the entire match. The flight renderer batches the model in its first pose and uses its existing motion controls and single aft exhaust effect. The arrival sequence is an asset preview. Selecting the ship does not start an automatic docking sequence.

## Animation and posing

Open **Lonestar.blend**, select the timeline and press Space. The matching game file **Lonestar.glb** includes one six-second animation, **Lonestar • arrival**, at 24 fps. **Arrival.mp4** shows the bow in motion. The movie uses a separate close-up camera.

| Frames | Visible action |
| --- | --- |
| 1–30 | The collar is seated. Blue lights pulse in sequence beside both lenses. |
| 30–66 | The sleeve extends forward and the eight shoes rise from the rim. |
| 66–85 | The shoes tilt inward and hold. The lens bezels reverse their sweep. |
| 86–96 | The shoes release and settle back against the sleeve. |
| 96–144 | The sleeve returns to cruise position. The first and last poses match. |

The Blender root is **Lonestar**. Forward is local +Z in Blender, +Y in the GLB, and +X after the flight renderer applies its orientation. Keep the root unscaled when editing child motion. Duplicate the action before changing the preview.

- **Docking sleeve** controls axial travel. The eight **Dock shoe** children inherit it. Key their local tilt and height for a different attachment gesture.
- **Survey lens** has a rotating bezel and three independently keyed watch lights on each side. Scale the lights along local Y to change the pulse. The gold badge stays still.
- **Stacked ceramic cladding** holds the raised tile geometry in batches by finish. Tiles have no independent damage states. The four **White cap** and four **Fairing** groups remain separate for posing. They have no deployment clip.
- The Blender file retains procedural finishes and edge modifiers. The GLB uses simplified materials and omits bevel modifiers. Edit the Blender file for close renders.

## Intended encounter behavior for a future scenario

1. Introduce the ship coasting with the main drive dark. Keep the approach deliberate and let the player recognize the silhouette before the insignia becomes readable.
2. At close range, present the gold star and security designation. A contact or dialogue event can identify Special Task Group Four. The lens lights are a visual cue only.
3. For a cooperative docking scene, stop at frame 77 once the two vessels are aligned. Maintain the relative pose until release, then resume the clip. An interrupted approach should return the collar to its cruise pose.
4. If the story calls for a boarding party, use a separate character or EVA sequence. The ship remains on screen as the point of origin. No crew deployment or docking physics are bundled here.

The visual references are the closing encounter in *Theft of Fire*, project paragraphs 5600, 5623–25, 5629–30 and 5640. The docking animation, light cues and proposed encounter transitions are original additions for the game.

