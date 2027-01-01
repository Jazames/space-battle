# Space Battle — White Cat prototype

A static Babylon.js orbital combat game with the authored White Cat, mouse-directed railgun, individual fragments, three missile payloads, sensor-limited AI, and a real stellar catalog. Default: March 14, 2100, 500 km above Europa.

## Run and distribute

Requires Node.js 18 or later; no package installation:

```sh
npm start
# http://127.0.0.1:5173/
npm test
npm run build
```

If Node is not on PATH, the bundled executable is `C:/Users/James/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node.exe`. Run it with `scripts/serve.js`, `--test tests/*.test.js`, or `scripts/build.js`.

Publish `dist/` to GitHub Pages or another static host. Relative asset paths support repository subpaths. Babylon, ephemerides, stars, textures and the ship GLB are bundled; gameplay makes no live astronomy requests. Blender sources, videos and reference renders stay outside the distribution. Opening `index.html` as `file://` is unsupported.

### GitHub Pages

1. In the GitHub repository, open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
2. Push to `main`. If the first push happened before enabling Pages, open **Actions → Publish Space Battle → Run workflow** and choose `main`.
3. Copy the deployed site URL from the `github-pages` deployment. Set up an HTTPS redirect at `battle.granket.net` to that full URL, including the repository path and trailing slash. A redirect changes the address shown in the browser.

[Publish Space Battle](.github/workflows/pages.yml) runs the tests and build under Node.js 24 and publishes only `dist/`. Subsequent pushes to `main` repeat this process. The workflow uses GitHub's built-in deployment credentials. No personal access token or custom domain file is needed.

## Controls

- Pilot navigation uses the current orbital body as its reference. Cyan VEL and RETRO circles mark prograde and retrograde. Purple NORMAL and ANTI-NORMAL triangles mark the two directions perpendicular to the orbital plane. Gold RAD OUT and RAD IN diamonds point away from and toward the body. Follow the edge chevrons to bring a direction into view. AFT means behind the ship.
- Pilot contact markers show range in metres or kilometres. A tilde marks an estimate. The map’s cyan cone points along the ship’s nose in 3D. The white dotted path shows where its velocity takes it.
- Select a ship or missile in combat or on the map. The combat view’s TARGET arrow points to the current track, even when there’s no firing solution. If the target leaves the view, follow the edge arrow. BEHIND means it’s behind the camera.
- Mouse: request railgun aim. The actual barrel slews at limited track/elevation speeds; the authored 200-degree track has end stops. White cursor is requested aim; green circle is the current barrel direction and dispersion footprint. Hold Space to fire. Fast-Burn Liner and Heian Maru have two mounts each, and Lonestar has three. All mounts track the same point and take turns firing. The dock shows the next mount and its heat. Each has independent cooling and skips its turn while out of alignment or unavailable.
- The combat mouse wheel adjusts dispersion, the pattern diameter at intercept. The default is 300 m and the minimum setting is 100 m. The gun uses a fixed 120 mrad half-angle. Wider shots break up earlier and narrower shots stay intact longer. The dock shows the automatic delay in seconds. The gun recalculates it as the locked target or nearest contact to the cursor moves. At less than about 415 m of shot travel, even immediate breakup produces a pattern smaller than 100 m. V cycles fine, moderate, and coarse fragmentation. G launches the selected missile. F is unbound.
- A/D: yaw left/right. W/S: pitch up/down. Q/E: roll. Steering always follows the forward pilot view.
- Left Shift increases throttle and Z reduces it. A full sweep takes seven seconds. Release to hold the setting. X cuts thrust immediately.
- Right-drag either external view to orbit. On ships with missiles, left-click a contact to lock, then press G to launch the selected payload. R resets the map angle. P pauses local or host games.
- Options lets you remap keyboard controls, swap left and right mouse actions, invert either Y axis and reset controls without changing volume or difficulty.
- Click the crew strain readout at bottom right for detailed vitals. High strain flashes, then pilot vision blurs and darkens. Each crew member has independent exposure and recovery state; this is a gameplay model.

The fusion plume has a thin white-hot core, orange envelope and animated turbulent tail. The exhaust helper also supports a shorter blue chemical flame; fusion is the only active propulsion mode in this demo. The GLB is scaled to 160 m long for gameplay. Cargo mechanisms stay closed, while the gun carriage and barrel articulate.

Amber translucent dots predict each observed contact's motion through the estimated projectile arrival time. Prediction assumes its last observed acceleration continues and accounts approximately for projectile gravity. It is an aiming estimate, not a promised hit. The HUD reports incoming closest-approach time.

## Combat and sensors

Railgun rounds travel at 8,000 m/s relative to the firing ship. Each shot breaks into 1,536 fine, 512 moderate, or 30 coarse individually integrated shards. Swept collision catches hits between steps. Fine shards primarily damage sensors; larger shards can penetrate armor and damage sensors, weapons, reactor and engines along their path. Fragment mass/energy, armor, capped-cylinder hull geometry and internal component volumes are gameplay approximations.

Conventional, nuclear and CHAMP missiles draw from separate ammunition stocks and share one launcher cooldown per ship. Lonestar Security can launch every 5 seconds. Heian Maru, the Fast-Burn Liner and the Flight School White Cat need 20 seconds between launches. Missiles carry independent seekers and use retarded target observations. Nuclear damage falls off over a local 2.2 km radius; EMP reaches 1,000 km. The forward camera recovers after six seconds and the rest of the sensors after twelve. In Sedna Heist those times are ten and twenty seconds. Leela’s decision window remains ten seconds. Ship destruction triggers nuclear damage and EMP, with cascades guarded against repeated detonation. These are fictional game rules, not real weapons engineering. Reference-surface collisions destroy ships; atmospheric drag is absent.

Sensors acquire emissions from thrust or firing, then maintain a track. Close contacts inside 15 km are easy to reacquire. EMP breaks firm tracks into extrapolated estimates with increasing uncertainty. Measurements come from a bounded historical buffer at retarded light-travel time; blind estimates propagate observed motion and gravity, never hidden target maneuvers. The AI receives its ship state and sensor track only. Hidden hull state and hostile projectile displays are omitted during sensor loss. Hostile projectiles and remote combat events now wait for signal arrival. Projectile tracks extrapolate from bounded historical observations; the history horizon is capped at two seconds.

Training has a passive opponent; the duel uses sensor-driven AI. After victory or defeat, surviving objects continue to coast and explosion effects decay. Restart begins another battle.

## Astronomy and model coverage

Location selects a UTC day in 2026–2326 and an orbit around any planet, Earth's Moon, a Galilean moon or Sedna. Altitude is above the mean reference sphere. Phase and inclination specify an inertial J2000 starting orbit, not surface longitude/latitude. Default phase starts on +Y with velocity toward −X. Moon insertion is limited to 40% of its Hill radius.

Sedna Heist shows a spoiler warning before the briefing. After a loss, the action continues for three seconds. Retry encounter restores the start of the current act, including damage and ammunition.

Sedna Heist starts just after Miranda’s rescue. White Cat coasts in a circular orbit 100 km above Sedna. Three Lonestars in opposing orbits clear the horizon after 30 seconds if you coast. Another 21 pursuers start more than 900 km away. Twelve more approach at staggered inclinations, leaving three less heavily guarded sectors near the limb. Even those routes have overlapping intercepts. Hunters use White Cat’s observed velocity and acceleration to predict the earliest crossing their sustained thrust can reach. They keep leading that burn while dodging. Changing course can spoil their intercept. Act 1 pursuers start aiming within 300 km and open fire at 200 km or closer, even if White Cat has not fired. A firm track and an aligned gun are required. They fire fine fragments at the predicted intercept to disable exposed equipment, with a maximum 500 m dispersion and eight seconds between shots. Shooting at a hunter provokes that ship and its two nearest armed allies for the rest of Act 1. Other armed allies within 600 km of the target join in, up to eight allies total. A free-aim shot counts if the barrel points within 2° of a ship. Responders can fire beyond 200 km once they receive the signal, track White Cat and align a gun. Each has one distant slug in flight at a time. Every hunter the round could reach attempts to dodge. The crew consists of a pilot and physician. Their sustained limit is 5.5 g against 4 g for the 36 pursuers. Higher throttle uses normal crew strain and blackout rules. Escape Sedna on an outward, unbound trajectory while keeping the engine and optical and ranging coverage in all six clusters intact. After at least five minutes of flight, the drive cuts out once every pursuer is astern and falling behind or none can reach a close intercept within 12 km. The forecast assumes a continued burn along your heading, capped at your crew’s sustained limit, and allows each hunter to accelerate in any direction. The outage lasts at least six minutes and scales with the fleet’s distance. A direct CHAMP hit permanently disables White Cat and ends the mission. Shooting down an incoming CHAMP detonates its EMP at the interception point. One ship fires a single CHAMP 20 seconds after White Cat first applies fusion thrust in Act 2, even if the launcher is still beyond 500 km. Later salvos keep at most three hostile missiles in flight at once. In Act 3, the four ships start 600 km away on courses that meet a steady 5 g escape burn in about three minutes. Use L during a nearby EMP or nuclear blackout to let Leela turn, burn and coast.

After ten minutes the Snark gives away White Cat's position. White Cat starts Act 3 burning at 4 g away from the group. The mining torchship and three escorts receive exact updates even during silent coasting. Destroy the mining torchship to give Leela a chance to burn clear and win. The other three ships are optional targets. The mining torchship uses Hard tactics without missiles and dodges toward the uncovered aft sector of White Cat’s railgun. It opens fire after four seconds and keeps firing as heat and alignment permit. The three escorts stagger their bursts of moderate fragments. Each burst aims one shot at White Cat’s predicted intercept and one on either side, up to 1.2 km away. The pattern rotates between bursts and tightens as flight time shortens.

To fly around Sedna outside the heist, select it in Location during an existing game. The game interpolates bundled [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) geometric positions and velocities for 90377 Sedna (solution 51) at 10-day intervals. Local gravity uses the [Herschel diameter estimate](https://arxiv.org/abs/1204.0899) of 995 km and an assumed density of 2,000 kg/m³ because Horizons supplies no GM. The rotation period is 10.273 hours. The pole, spin phase and surface appearance are illustrative.

Vendored Astronomy Engine 2.1.19 computes geometric positions for the Sun, eight planets and four Galilean moons, refreshed each simulation second. Ships use selected-body point-mass gravity and velocity-Verlet integration at 60 Hz. Parent gravity, tides and oblateness are not integrated. UTC conversion assumes TT−UTC = 69.184 seconds; future leap seconds are unknown. A JPL Horizons regression for Europa at the default epoch differs by 179.846 km, within its 300 km test tolerance. This is not a navigation-grade or 300-year accuracy guarantee.

Planet axes and spin use Astronomy Engine's date-dependent rotation model. Galilean moon meridians approximately face Jupiter, without libration. Finite-Sun spherical occluders create eclipses on body surfaces and change ship illumination. Distant bodies use angularly faithful compressed proxies. Ring shadows, terrain shadows, atmospheric scattering/refraction, aberration and photometric exposure remain approximations or absent. Eclipse timing inherits ephemeris errors.

The HYG 4.1 catalog contributes 8,920 stars of magnitude 6.5 or brighter, with catalog Cartesian position, velocity, magnitude and color index. J2000 positions propagate to the scenario epoch with proper motion and observer parallax. Display color and point size are artistic mappings. Credits, source hash and CC BY-SA 4.0 terms are in `assets/stars/ATTRIBUTION.md` and `assets/stars/LICENSE.txt`; `scripts/build-stars.js` regenerates the subset from the raw catalog.

World atlas displays eight planets and 22 major moons. Twenty-eight bodies have bundled maps; Earth clouds and Saturn rings bring the image count to 30. Oblate giants and approximate triaxial small moons improve silhouettes. Hyperion and Proteus use illustrative crater relief, not surveyed terrain. Titan's atmospheric map is an artist concept; several Voyager mosaics have significant unmapped areas. Extra atlas moons do not yet have battle ephemerides. Coverage, rights, sources and hashes are in `assets/MODEL-ASSET-MANIFEST.json` and beside each model.

## Multiplayer

Open the same build over HTTPS or localhost and choose **Multiplayer (untested)**. The host and up to three guests each fly their own ship in a free-for-all.

1. Choose your ship. Under **Host a game**, click **Create invite code** and **Copy invite code**. Send the same complete code privately to all guests.
2. Each guest selects **Join a game via a code**, pastes the invite and clicks **Create return code**. Copy the return code and send it back to the host. Keep the tab open.
3. The host pastes one response at a time and clicks **Accept return code**. The box clears after the handshake succeeds. Check the roster and click **Start match** when everyone is present. Starting locks the roster. Generating a fresh invite invalidates outstanding replies.
4. The host controls location, pause and restart. Keep the host tab visible. The host runs the simulation and sends each pilot their own sensor-filtered snapshots at about 20 Hz.

The shared invite bundles separate WebRTC offers. Guests answer each offer in a single return code. The host applies one answer to an available connection and guests close unused candidates. With multiple slots the host initiates connectivity checks to avoid competing replies. Google's public STUN assists direct discovery. There is no signaling server or TURN relay, so restrictive networks can block the connection. If the shared invite fails, the host can open **Connection and recovery** and select **Create single-guest invite**. This exchanges addresses in both directions for one pilot at a time and preserves established links. Treat all codes as private and play with trusted pilots.

**Recovery.** If a link drops, the match pauses. After a page refresh, open Multiplayer in the original browser and choose **Recover match**. The host sends a fresh invite to the missing pilots, accepts their fresh return codes and chooses **Resume match**. A brief interruption can recover without new codes if the original connection survives. Refreshing a page destroys its WebRTC transport. Old codes cannot restore it.

On connection both browsers save a small match reference cookie and use local IndexedDB for the pilot identity or host roster and game. The host saves a checkpoint about every two simulation seconds. A host refresh resumes from the latest completed save. Recovery requires the original browser storage and all original guests. Saves expire after 24 hours. **Disconnect** or **Forget** clears local recovery. Starting a new session replaces the previous recovery option.

## Validation and attribution

Run `npm test` for the regression suite covering orbital stability, ephemerides, catalog assets, geometry, star propagation, persistent throttle, camera axes, barrel slew, per-shard fragmentation, missiles, penetration, nuclear cascades, blackout, sensor/AI isolation and eclipse geometry. The suite builds the static distribution. Browser inspection verified authored-model loading, star rendering, attitude changes, throttle/cutoff, fusion exhaust and railgun cooldown without logged errors. See `IMPLEMENTATION_STATUS.md` for limits of that validation.

Babylon.js 9.38.0 and its glTF loader are bundled under Apache 2.0; see `vendor/BABYLON-LICENSE.md`. Astronomy Engine by Don Cross is MIT licensed; see `vendor/ASTRONOMY-LICENSE.txt` and metadata. HYG by David Nash/Astronomy Nexus uses CC BY-SA 4.0. Solar System Scope maps are CC BY 4.0; NASA/JPL/USGS source terms are preserved in the asset manifest. The White Cat uses the swivel variant. Four additional ships use the supplied Foundry animated exports.

## Fleet selection

Choose your hull and opponent under Single player scenarios. Multiplayer pilots choose their own hull before creating an offer or answer. The browser remembers your selection for subsequent flights, including the tutorial. Only a catalog ID crosses the network.

Black Cat carries White Cat’s cargo rig and single railgun under midnight enamel and graphite panels. The mining torchship has twelve ore canisters and a four-jaw grapple that opens and closes in the preview.

White Cat, Black Cat, Fast-Burn Liner, Heian Maru, Ice-Tow, Tuf Voyaging, the mining torchship and [Lonestar Security](assets/foundry-animated/Lonestar/README.md) share flight controls and core hull hitboxes. Every shot and launch flash uses the firing barrel’s own tip. Lonestar alone has automatic point defense within 1 km against hostile missiles at any speed and other slow projectiles up to 2 km/s relative speed. Railgun rounds and fragments bypass it. Permanent ablative armor treats moderate hits as fine, including exterior damage. Hulls fit the same display length. The new ships use their starting flight poses, with exhaust at their own drive ports. The deployment clips are previews of mechanisms, with no cargo release, escape pod or grapple gameplay yet.

## Latest gameplay update

AI-controlled Heian Maru and Ice-Tow start facing away from the player and fly straight without dodging incoming fire. They can still return fire. Human pilots retain normal steering and multiplayer starting orientations.

The demo now defaults to the armed AI duel; passive gunnery practice remains selectable. The host distributes fragments evenly over the dispersion disk using a golden-angle spiral with a seeded rotation and small positional jitter. HUD particles are illustrative samples, not a preview of the next random shot.

Fusion full throttle reaches 12 g. Pilot tolerance is 6 g and engineer tolerance is 5 g; doctor and gunner retain 4.4 g and 5.6 g. The runtime ship moves the railgun and its support geometry forward by four authored model units, with matching muzzle and damage-hitbox calculations. Barrel articulation extends from -20 to 200 degrees (20 degrees below the track); the original Blender/GLB source is unchanged.

## Fairness and release validation

F4 opens the local AI audit view with its believed target position, observation age, uncertainty, aim and firing reason. AI receives a copied whitelist of its own state plus its observed track. Tests alter hidden position, thrust, attitude, hull and sensors and verify identical decisions until observation. Kill outcomes and combat controls use observed destruction, preventing premature outcome information. All pilots refresh their observations every 0.35 seconds and use the same prediction logic.

The uncertainty HUD draws a dashed radius around blind estimates. Reactor health and critical component/hull warnings are shown. Eclipse candidates are filtered for possible alignment including target-radius parallax before the four-occluder budget is applied.

Networking protocol v2 chunks messages into small ordered pieces with bounded assembly, timeout, cleanup and backpressure. Old offers are incompatible. Regression tests cover a 900 KB payload; the old 256 KB limit was exceeded during heavy fragment battles and could silently stop snapshots.

To profile Sedna Heist Act 1, run `node scripts/profile-sedna.js chase` for 300 m dispersion, then `node scripts/profile-sedna.js wide` for early breakup at a diameter of 20% of shot range. Both use seeded random targets, 5.5 g, fine fragments, normal cooling and real enemy responses. Each update measures one 60 Hz step, a sensor snapshot, and the cost of transferring and reconstructing its visible projectile buffers with structured clone. Rendering is excluded.

Run `node scripts/profile-sedna.js capacity` to stress the limit separately. This benchmark alone clears the gun’s heat and cooldown, chooses random targets in the firing arc, fills the queue and triggers batched breakups. The budget counts future fragments. The active column counts actual objects. Inspect the per-tick JSON and V8 CPU profiles in `.work/sedna-load/`. To keep comparison runs separate, pass an output directory after the mode. The one-tick breakup samples are stored separately from the following steady-state samples.

Run the reproducible CPU workload with `node scripts/profile-sim.js`. One Windows run with 1,920 peak projectiles measured 3.44 ms mean, 7.00 ms p95 and 29.38 ms maximum per simulation step including snapshot serialization every third step. These are CPU measurements, not GPU frame-rate results. Peak snapshot size was about 523 KB, so heavy battles can consume substantial network bandwidth. Static asset tests resolve the app beneath a GitHub Pages-style repository subpath.


Visual diagnostics are available only in the source preview at `/render-diagnostics.html`; the WebRTC transport diagnostic is at `/scripts/network-diagnostic.html`. Neither HTML entry is copied by the production build. They provide repeatable checks for model mounting, muzzle positions and large actual data-channel transfers.

Before publishing: run the regression suite and build, review attribution files, serve `dist/` below the intended repository prefix, establish a match in two browsers, and check real mouse right-drag. Native right-drag is covered by handler tests but cannot be synthesized with the current automation interface. A physical-device and separate-network playtest is still required for release confidence.

The actual two-window game also connected through manual UI signaling and delivered a guest missile launch through the host simulation back to the guest HUD (ammunition12→11). This covers the real command/snapshot path; a complete human duel and held-key/right-drag interaction on physical devices remain playtest items.


## Local damage, emergency drive loss and repair

Open **Systems** for the internal cutaway, propulsion selector, compartment isolation/repair and instrument list. The visual ship size stays unchanged. Its authored .26-unit engine bore represents a1m physical inner diameter; this reference scales the2m outer containment cylinder and4m injection/cooling manifold. Hit volumes use the same local forward/up/right frame as the model and follow attitude.

Fragments intersect finite hull cylinders and exposed equipment, then spend penetration capability on angle-dependent armor and components along their swept path. Fine fragments damage external cameras, gun hardware, cooling and chemical equipment; they never penetrate the containment/manifold or create pressure breaches. Moderate/coarse fragments can breach the hull, cross internal volumes, damage power, attitude, cooling, communications, propellant and weapons, and continue until absorbed. Empty-space hits do not arbitrarily subtract reactor health. Material/armor response remains a gameplay approximation; this is not finite-element fracture or fluid simulation.

Penetrating the intact fusion containment cylinder destroys the ship. A disabling manifold hit cuts normal fusion and starts a2-second countdown. Ejection then produces3g forward acceleration for5seconds even if throttle is cut or the pilot blacks out. The expelled plasma column is visible; fusion remains offline for the rest of the match. Six service hours are recorded as the minimum repair requirement; the prototype has no persistent campaign workshop or real-time repair scheduler. A fresh match restores the core. Chemical backup can be selected in Systems, supplies up to0.5g from limited propellant, and survives only if its own equipment is intact.

Pressurized bridge, habitat and engineering compartments leak according to breach area and compartment volume. Open bulkheads share atmosphere; isolation protects other rooms. Select **Repair breach**: a conscious engineer with a kit needs90seconds strictly below2g. Higher acceleration pauses progress. Nearby new damage resets the patch progress without charging a second reserved kit. Completion consumes one kit and seals one breach; it does not repair armor or internal equipment. Repressurization consumes reserve air. There are four starting kits. Crew health responds to low compartment pressure; a conscious doctor stabilizes living crew when conditions allow. These are simplified game rules, not physiological predictions.

Damaged cooling loses coolant and raises heat under load; heat and damaged power reduce available thrust. Structure limits safe thrust, attitude-system damage reduces rotation authority, railgun damage slows reloading or disables it, and communication failure degrades ship sensor data links. Damaged chemical supply loses propellant. Restart restores systems.

## Sensor instruments and damage

Six exterior clusters carry78 individually tracked instruments: wide visible cameras, fixed8× multi-object tracking arrays, near/mid/far infrared, ultraviolet, radio, microwave, radar, lidar, X-ray and gamma detectors, plus triangulation antennae. Instruments have field of view, pointing direction, cadence, magnification, health and channel capacity. Range limits and signal strengths are game tuning, not engineering specifications.

Any active fusion burn gives both players and AI a firm track as soon as the signal arrives at light speed. A single functioning receiver suffices, regardless of pointing, distance or normal acquisition time. Losing all ranging instruments still leaves an estimated distance. Destruction, total sensor failure, loss of power or communications, and sensor blackout prevent tracking.

When the burn ends, normal tracking rules resume. Coasting craft primarily supply visible/thermal evidence. Chemical thrust reveals visual/infrared signatures; railgun pulses reveal the ship to triangulation antennae. Confirmed tracks persist while any passive telescope operates, retaining estimated range if ranging is lost. All-telescope failure or EMP interrupts continuity. Acquisition integrates received evidence over time. Damage creates blind sectors, slower measurements, fewer simultaneous tracks and greater angular uncertainty. Losing ranging leaves bearing-only contacts with inherited range uncertainty; camera-only projectile observations contain no hidden position/velocity. Priorities allocate channels to missiles, selected target, ships or debris. Power/comms failures degrade the whole suite; EMP temporarily suppresses operating capacity without repairing hardware on recovery. AI uses these same observations.

The source-only `damage-diagnostics.html` exercises manifold ejection, pressure loss, a90-second patch and instrument destruction using the actual simulation. It is not included in the production HTML build.


## Missile guidance update — 2026-11-30

Detected railgun fire pulses the border yellow for two seconds. Click the warning to face the most recent shooter and lock its track. If tracking is lost the camera turns toward the flash. An incoming missile takes priority with a blinking red border. Click the alert to face the nearest incoming missile and lock its red intercept marker. A bearing alone can turn the camera but provides no firing solution. In multiplayer, you can track missiles heading for other ships. Only the targeted pilot receives an incoming warning, and only after their sensors detect the missile.

Missiles have 6 m procedural bodies, tapered noses, payload markings, steering ports and blue chemical exhaust. Every payload has a five-minute flight limit. Constant thrust and fuel consumption reduce launch mass by a third. Acceleration rises from 20 g at launch through 24 g after 150 seconds of burn to 30 g at burnout. They inherit launcher velocity plus a 100 m/s launch impulse. In the combat view, a blue diamond labeled “our missile” has dotted guidance marks toward the launch target. Changing the gun lock leaves that target unchanged. Onboard seekers retain a target identity and update from light-delayed target history, independent of the launching ship's communications.

Guidance repeatedly solves the earliest reachable intercept under the target's measured constant acceleration, remaining burn and local gravity approximation. The missile turns through the same angular momentum and orbital physics as a ship. Steering jets provide limited torque, and the autopilot requests up to 90° per second. Thrust follows the actual nose direction. Heading changes take time and preserve velocity. Every live seeker that receives a railgun flash from its target dodges regardless of where that shot was aimed. The missile turns toward a sideways burn until it is about 1 km from its predicted undodged path, then steers back toward an intercept. The dodge uses the same finite fuel supply. New pulses during an existing dodge do not extend it indefinitely.

Swept railgun/projectile collision covers the full missile body. Any nick detonates a conventional payload immediately; outside the incoming CHAMP exception in Sedna Heist, nuclear/EMP payloads become inert, unpowered debris without their warhead effect. Burnout and ordinary age expiry do not detonate missiles. In dogfights only Lonestar launches missiles, on Medium and Hard.

Crew blackout recovery requires acceleration at or below individual tolerance for five seconds. Continuous unconsciousness for 120 seconds kills the crew member. The AI limits commanded fusion acceleration below the least tolerant living crew member and rests if anyone is unconscious or nearing blackout.

## Contact HUD and rapid railgun fire

Top contact cards show sensor-observed ship orientation from the player ship's line of sight. Lost tracks keep a translucent last-seen silhouette and say "searching for target". Blue railgun flash markers require a received triangulation signal; their countdown is an estimated possible arrival, refined to closest approach when a projectile is observed. A flash alone does not establish that a shot will hit.

Click the final amber intercept square to lock the gun onto its continuously recomputed solution; click empty space to release. The barrel still traverses at its physical speed. The intercept solver finds the earliest constant-acceleration solution, accounting for muzzle offset, inherited launcher velocity and projectile gravity. Integration tests fire rounds with both ships powered and moving, with and without orbital gravity. Fragment dispersion and future maneuvers still cause misses.

Railgun cycling takes 0.25 seconds with healthy hardware. Each shot adds 25 heat; normal cooling removes 18.75 heat/second. Three rapid shots cool completely within four seconds. A fourth rapid shot enters the red zone but remains usable; a fifth triggers a ten-second overheat lockout, after which the gun is cold and usable.

Intercept forecasts have no fixed 90-second horizon: the solver bounds all finite polynomial roots and selects the earliest positive intercept. Dots span the complete flight time, with future ship-to-ship range and shot travel distance shown. The firing footprint uses the solved shot travel distance. Unreachable targets show no intercept marker. Rounds and their fragments are retained through the predicted flight instead of expiring after 35 seconds. Forecasts use observed constant proper acceleration with numerical orbital refinement. The same moving-parent gravity model drives both prediction and actual projectiles. If numerical refinement fails, the analytic solution is retained; future target maneuvers remain unknowable.

## Flight school

The training formation starts 95,000 km above Saturn, beyond the main rings. The ships approach at 150 m/s so the velocity exercise is practical at low thrust. A target 14 km away and a second craft about 24 km away match your acceleration. Practice weapons record real collisions without damage. The incoming conventional missile takes about 25 seconds on a steady coast, flies without evasive maneuvers and retries after a miss.

Flight school runs 18 steps in one continuous flight. Start from the main menu or Controls → Flight school. The first dogfight also offers a reminder. Your reminder preference is stored in a path-scoped cookie for one year.

The top strip leaves all three panes visible. A checkmark confirms the current exercise. Next or Enter advances at any time. Space advances except in the railgun and interception exercises, where it fires. Custom bindings replace these defaults. Match the green marker to within 5° of your velocity direction. During interception the instructor cuts thrust and selects fine fragmentation with minimum dispersion. Click the incoming missile alert to aim. Select a ship and press G to launch a missile in the next exercise.

See the [tutorial and controls review](TUTORIAL_REVIEW.md) for practice rules, control discrepancies and coverage measurements.

## Game menu and onboard audio

Choose a planet or moon under **Orbit around** before launching a Dogfight or hosting a multiplayer match. The host chooses the location for all pilots. The in-game Location menu also sets the altitude, date, phase and inclination. Switching to a moon that cannot support the selected altitude resets it to 500 km.

Dogfights and two-player multiplayer matches start 500 km apart on opposing orbital paths. With three or four pilots, the starting points are each 250 km from the crossing and the approaches are spaced 120° or 90° apart. All ships start at the chosen altitude. Coasting brings them to the crossing at the same time, including corrections for the parent planet’s gravity around moons. Thrust and steering can change the encounter.

Dogfight sets altitude and velocity for a head-on crossing after 300 seconds of coasting, measured from spawn. The approach is circular where the selected body and altitude limits allow it. A custom altitude keeps the same separation and crossing time. Multiplayer keeps its circular starts and body-dependent timing.

Ganymede (6 km altitude), Io (8 km) and Sedna (50 km) offer **Below horizon** starts. With both ships coasting, the opponent clears the horizon after about 25, 31 and 45 seconds respectively. The intervening surface blocks tracking, fusion signatures, railgun flashes and missile guidance. The dogfight map opens at a 750 km radius so a visible opponent is in targeting range on the map.

The first five seconds of a dogfight are for maneuvering and targeting. Both pilots can fire railguns and launch missiles when the countdown reaches **FIGHT**. Pausing freezes the countdown. Pilots start with the drive off, except Heian Maru and Ice-Tow AI still point and burn away from the player. Pursuit, evasive maneuvers and Hard AI range control can change the pass.

Options save volume and keyboard bindings in local browser storage. Duplicate keys swap assignments, and Controls and Flight School reflect the bindings.

Cockpit audio starts after a user gesture. You hear your own railgun fire, missile launches, incoming hits on the hull or equipment, and your ship's destruction. The drive hum follows actual engine thrust. Distant weapons and explosions are silent. The four physical effects are locally bundled samples created with Sound.

Your instruments beep twice when they detect hostile railgun fire. A two-sweep missile siren repeats every four seconds while your sensors report an incoming missile. Rapid volleys and fragment impacts are grouped to keep alerts distinct. The crew blackout warning remains separate. Pause, mute and the main menu silence cockpit audio.

Nuclear destruction uses an eight-second yellow-white cloud and a white-hot core.


## Match flow, tactics and multiplayer refinement — 2026-12-01

Victory opens the debrief immediately upon confirmation. Defeat and mutual destruction wait for the loss animation. The debrief appears with elapsed time, own shots, remaining hull and surviving crew. Fly again restarts; Main menu exits. Multiplayer rematches are host-controlled. Tutorial prompts and lessons suppress the debrief.

### Opponent difficulty

Select a pilot in Options. The choice persists between sessions. Medium replaces Standard, including for existing saves. Sensor capability, observation timing and aim prediction are identical across levels.

| Level | Flight | Fire |
| --- | --- | --- |
| Novice | Dodge every third observed shot | Return one or two shots per incoming volley |
| Easy | Alternate sides, aim for a 2 km offset at arrival and return to the initial intercept path | Three shots about every ten seconds |
| Medium | Aim for a 4 km offset in a random direction | Regular firing cadence and cooling breaks |
| Hard | Change dodge directions unpredictably and try to hold 50 km | Fire at the highest sustainable pace with a valid solution |

Novice and Easy use Fine fragments until a fresh, ranged observation shows the opponent has lost weapons, propulsion, attitude control, usable power or sensor coverage toward the AI. They then attempt a single focused Coarse shot across the entire battery. Novice still waits for incoming fire. They hold fire until they observe recovery. The shot uses normal damage and collision rules, so it can miss or fail to destroy the ship.

Detected shots within 1.25 seconds of one another form a volley. Fragments from one shot count once. Short flight times, thrust limits and crew strain can prevent a full dodge. Heian Maru and Ice-Tow retain their straight outbound flight on every level.

Only Lonestar Security, Heian Maru and the Fast-Burn Liner carry missiles. White Cat has a practice launcher in Flight School. The ship pickers identify missile carriers, and the cockpit shows payload and launch controls only when a launcher is fitted. Only Lonestar Security launches missiles automatically in Dogfight. Medium uses the normal cooldown. Hard schedules a salvo of one to four conventional missiles at the start and every three minutes thereafter. Each launch still requires a firm track, available ammunition and a ready launcher. Manual controls are unchanged.

Run `node scripts/playtest.js` for seeded AI matches. Two Novice pilots will wait for one another to shoot.

Snapshots omit duplicated data, send object deltas with periodic full baselines, and reuse encoded JSON. The guest renders with a 75 ms movement buffer and at most 100 ms extrapolation. Lost contacts and blackout take effect immediately. Manual reconnect preserves the host match. Page refresh recovery uses the local checkpoint and fresh codes described above. Host migration is unavailable. Remote controls are bounded and diagnostic/state-change fields are rejected. Both players should run the same build.

Earth’s Moon is now selectable with GeoMoon ephemerides, lunar orientation and the existing lunar surface map. Moon battles include Earth’s differential gravity; Io, Europa, Ganymede and Callisto include Jupiter’s. Parent motion is sampled every five seconds and interpolated. Numerical aiming and live flight share velocity-Verlet integration. Independent long-flight RK4 validation stays within two metres in the tested Galilean case. Solar tides, other moons’ perturbations and nonspherical gravity remain omitted.

Railgun flash pulses remain visible while overlapping labels are grouped into volleys, with a nearest-arrival countdown and placement clear of HUD panels and intercept markers. Camera resets between scenarios. Repeated intercept queries within one snapshot reuse their result.

Browser checks covered menu/options, dogfight launch and defeat/retry, continuous tutorial flight and practice interception, lunar insertion, and two local WebRTC peers exchanging weapons, reconnecting and restarting. Real separate-network compatibility and low-end GPU performance still need testing. The 1,920-fragment CPU stress run, including 20 Hz snapshot encoding, averaged 4.54 ms with 10.02 ms p95 and a 79.14 ms worst spike; this excludes rendering and network transit.

A complete local two-peer match was also verified through the UI: guest nuclear launch, host defeat, delayed sensor-confirmed guest victory, correct crew totals, host-only retry, and synchronized ammunition reset. Neither peer reported browser errors.


## Individual cold-gas attitude control

The White Cat’s 24 authored cold-gas jets now produce forces and torques about its configured center of mass. A bounded allocator redistributes firing among healthy jets every control step, accounting for partial health, available power and attitude-controller damage. Pitch/yaw/roll commands request angular rates; releasing them requests active braking. With no working jets or power, existing angular momentum persists. Asymmetric residual forces contribute to actual ship acceleration. The pilot view follows the resulting ship attitude.

Fine fragments can destroy exposed jets without penetrating the hull. Systems → Cold-gas attitude control lists each jet’s health and firing state. Visible pale gas plumes come from the matching authored nozzles. Mass, inertia and jet-force ratings are provisional gameplay values: the GLB provides geometry, not engineering mass properties. The configured CG sits just inside the large cargo cylinder at its junction with the engine spine. The tail swings around that point; model, muzzle, remote contacts and damage transforms share the same offset. Gas depletion and automatic mass redistribution after fuel consumption or core ejection are not modeled.


Confirmed target destruction now persists in tracking cards and the aiming HUD after subsequent sensor loss. If sensors miss the destruction, the match sends a final result after the eight-second explosion and signal travel time. A lost track alone never counts as a victory. Each railgun shot now produces 1,536 fine, 512 moderate or 30 coarse shards, retaining per-shard damage and even spacing with light jitter. The active-projectile threshold is9000; fragment graphics share one instanced mesh while their collision simulation remains individual.

Nuclear clouds are white-hot and drift at the destroyed ship’s detonation velocity, while instantaneous damage and the sensor emission origin remain at the detonation point. Fragment coverage tests trace dispersed shards through the actual hull at multiple orientations and offsets, including the edge of 100 m coarse, 300 m moderate and 500 m fine patterns. These dispersion diameters are guidelines. Movement, aim error and target shape affect hits.

Fragment performance: every shot retains all 1,536 fine / 512 moderate / 30 coarse physical shards. A stable sample of at most 96 tracers per shot is sent to the renderer and multiplayer clients. Invisible shards still integrate gravity, hit ships and intercept missiles. Sensor observations and incoming-threat calculations retain the full physical population. Sensor scans skip exhausted instruments. Each physics interval, the game checks the swept bounds of each shot against ships and missiles once. Individual fragments test only the candidates for their cloud, in the original collision order. The next interval checks the bounds again so ships can maneuver into a cloud.

The worker retains each shot’s fragments, display sample, and reserved count across ticks. Motion updates the next set of bounds and sensor totals in one pass. Shared gravity alternates between two position buffers to preserve both endpoints of each sweep. Missile defense only visits eligible objects. The worker rebuilds these indexes on checkpoint restore.

The worker transfers visible railgun tracers and incoming warnings in double-precision buffers. The UI restores their original ordering alongside missile contacts. Local rendering skips network replay checkpoints. Each multiplayer guest still gets a separate sensor-filtered view and replay data.

Multiplayer railguns use versioned seeded shot descriptors: launch origin/velocity/time, breakup anchor, fragment settings and seed. The receiver reconstructs the stable display sample with the shared orbital integrator; the host alone simulates all shards and decides damage. Delta snapshots carry changing visible-fragment indices and corrections about every two seconds, plus periodic independent baselines for reconnect recovery. Missiles retain ordinary authoritative updates. Enemy descriptors require a sensor-received railgun alert and currently observed projectiles; otherwise only ordinary sensor-filtered observations are transmitted. Both peers should run the same game build.

Railgun capacity uses a 327,680-fragment budget (previously 32,768), including reserved shards in rounds still waiting for their fuse. A shot admitted just below the budget may exceed it by that shot’s count. Moderate AI shots aim for a 150–300 m diameter at the predicted intercept, widening with sensor uncertainty and flight time; missile defense stays tight. Firing alignment scales with the footprint and intercept distance.

Camera roll follows the ship while pitch/yaw remain independent of the orbit camera. Hull impact effects are short white-hot spark streaks, anchored to the damaged ship’s local hit point, and share one bounded instanced mesh.

Local and host physics run in a module Web Worker with one batch in flight; main-thread rendering and camera input continue independently. Exact swept cloud bounds reject distant collision pairs. Passed clouds retire only when conservative reachable-motion bounds exclude every surviving ship and missile through the remaining lifetime, including ship-launched missiles. Distant clouds share a linearized gravity field with a 5mm accumulated displacement budget; individual exact integration resumes within 5km of a potential encounter or when the error bound is exhausted. Sensor history groups distant fragment clouds and resolves individual shards near ships. All physical fragments remain available for collisions. DOM status panels refresh at 10Hz while rendering continues every frame.

Medium and Hard use moderate fragments against standard hulls and coarse fragments against Lonestar’s armor. A stable, fresh near-term solution narrows their dispersion without changing the fragment grade. Missile defense uses fine fragments.

F1 maximizes the pilot view, F2 combat and F3 the map. Press the same key to restore all three. Drag the vertical divider to resize the left column or double-click it to reset. Right-drag the map and combat views independently. In Options, Vertical controls lets you invert camera rotation and ship pitch separately. Both start off and persist between sessions. Steering and rolling preserve both angles. Scroll over the pilot view for optical zoom, the map for range or combat for dispersion. Middle-click the map to reset its angle. Select contacts in either external view and double-click to turn the combat camera toward a contact. Map dots trace coasting paths around the local primary, ignoring future thrust and third-body perturbations. The white path ends at the edge or after a full orbit. Other paths fade with distance.

Combat finishing: moderate/coarse penetrations can now reduce hull integrity to zero, including after fusion-core ejection; structural failure also destroys the ship. Live missiles detonate on exposed gun, sensor and RCS hardware as well as the hull. Surviving optical sensors can confirm destruction without ranging hardware, and a received destruction flash confirms a known target after EMP recovery without waiting for quiet-wreck reacquisition.
