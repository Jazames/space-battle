# Flight school and controls review

## What changed

| Area | Discrepancy and resolution |
| --- | --- |
| Flight continuity | The previous tutorial started a new scenario at each level. All 18 steps now share the same orbit, ships, time and player state. Restart explicitly starts a new lesson flight. |
| Instructions | The old panel obscured Combat. A separate strip above the viewports now holds the instructions, exercise result and navigation. |
| Progress | Earlier prompts accepted either roll key and one input per steering axis. Flight school now checks both roll directions, all four pointing directions and each external camera separately. A checkmark confirms success. You can advance without one. |
| Steering | The default keys are A left, S down, D right and W up. The tutorial follows the actual bindings and the independent pitch inversion option. |
| Throttle | A full sweep previously took about 3.3 seconds. It now takes seven seconds. The lesson accepts 17–30% for a requested 20%. |
| Camera and aiming | The pilot view follows the ship. Right-drag rotates either external view independently. A click on a track, its intercept or its map dot locks the railgun. Clicking empty Combat space releases it. The barrel still needs time to traverse. |
| Weapons | The missile launcher previously required a button click. G now launches the selected payload. The dock, help and instructions reflect remapped controls. The former EMP label now reads CHAMP (EMP). |
| Warnings | Detected railgun fire now also produces an expanding, fading light-blue wave on the map. The clickable yellow and red alerts still focus the shooter or incoming missile. |
| Remapping | Options previously omitted the function keys, missile launch and Leela. Keyboard actions are now rebindable, including tutorial advance. You can swap the selection and rotation mouse buttons. Reset controls preserves volume and difficulty. |

## How practice differs from a battle

- The ships hold formation at about 14 km and 24 km. A railgun slug travels 8 km per second, giving a coasting flight time of about 1.75 seconds to the nearer target.
- The first firing exercise checks that a shot actually left the gun. A hit adds confirmation. The interception exercise requires a real missile collision. The last exercise requires a target and an accepted missile launch.
- The interception exercise starts at zero thrust with fine fragmentation and minimum dispersion. A non-evading practice missile takes about 25 seconds to reach a coasting player. Maneuvering changes that time. A miss starts another attempt automatically. Practice impacts cannot destroy ships. In battle, missiles can dodge and carry live warheads.
- Space advances outside the two railgun exercises. During those exercises it fires. Enter and Next always advance. Rebinding fire or advance changes the corresponding prompts.
- The green target is a direction, independent of speed. It starts 30° from the current velocity toward local vertical. Completion requires a difference of 5° or less. The pitch ladder uses the selected orbital body's local horizon. It does not automatically switch when passing another body.

## Railgun terms and measured coverage

In the supplied *Theft of Fire* EPUB, dispersion describes shot patterns. The text also refers separately to fragment count and cloud density. It does not use “fragmentation” or “coarse” as named settings. The game uses **dispersion** for pattern diameter and **fragmentation** for fragment grade. The dock shows the automatic breakup delay in seconds. The cone half-angle stays at 120 mrad as the width changes.

| Fragmentation | Fragments per shot | Suggested dispersion | Sampled White Cat hull hits |
| --- | ---: | ---: | ---: |
| Coarse | 30 | 100 m | 1,728 / 1,728 |
| Moderate | 512 | 300 m | 1,728 / 1,728 |
| Fine | 1,536 | 500 m | 1,728 / 1,728 |

The [coverage test](tests/fragment-coverage.test.js) uses 12 seeded shots per grade at 10 km, three hull orientations, three radial offsets and 16 angles per offset. It checks for at least one hull intersection. A hit does not guarantee penetration or damage to a specific component. Smaller ships, missiles, oblique shots and moving targets can give different results.

The pattern uses an even spiral, a per-shot rotation and small seeded offsets. This limits clumping while keeping multiplayer replay consistent. Both players should reload the current build before connecting because the shot replay version changed.
