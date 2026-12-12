# Foundry animated fleet

Press Space in Blender to play frames 1–144 at 24 fps. Each GLB has one baked clip. Play the three departure clips once. The Tuf cycle returns to its starting pose.

## Tuf Voyaging

The book describes open front doors, crane, claw and cable in paragraphs 4577–78, 4584–89 and 4602. The wrist winch, loop and cradle are design choices.

Select CRANE CONTROLS in the Outliner. Open Object Properties, then Custom Properties. Hover over a value and press I to key a change.

- Payout moves the grapple along the wrist axis. Zero seats it and 17 is full extension in the example. The winch and loop follow.
- Grip moves the four fingers together from 0 (open) to 1 (closed).
- Bay open controls both doors. Leave it at 1 while the arm is out. There is no automatic stowage or collision handling.
- Rotate Crane • turntable on local Z and Shoulder and Elbow on local Y. The grapple follows the wrist. The linked cable segments follow a shaped path. There is no physics simulation or target attachment solver.
- Frames 1, 24, 54, 75, 96 and 136 mark the seated pose, release, extension, grip, retrieval and return. Use the Full cycle camera for playback.

## Other ships

- Heian Maru demonstrates four dronescoop departures. Edit Shutter and Dronescoop objects. Remaining ports are scenery.
- Fast-Burn Liner has 48 Escape capsule objects under the passenger decks. Adjust their location keys individually.
- Ice-Tow separates the Ice train from the tractor. The four Bridle objects retract and each Ice raft has its own origin.

Only the listed movements are animated. Earlier models remain in their original folders.
