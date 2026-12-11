# Space Battle implementation plan

## November 29 implementation update

The authored White Cat GLB now replaces Mock White Cat. Its railgun carriage and barrel articulate; fusion exhaust is animated. New mouse/ASDFQE controls, persistent throttle, camera-relative mode, dispersion HUD, lead dots and crew strain warnings replace the initial controls.

Individual fragments, three missile payloads, local nuclear damage, broad EMP, penetration and component health are implemented. Historical sensor observations and sensor-only AI are implemented. HYG stars, date-dependent planetary rotation, approximate synchronous Galilean moon orientation and spherical eclipse shadows are implemented. See README.md for current controls, coverage and remaining approximations.

Remaining validation: two-browser multiplayer with the new commands; sustained frame-rate profiling; independent visual audit of every map's meridian registration and eclipse timing. Remaining simulation work: light-delayed projectile sensing, richer component geometry, independent crew physiology, parent-body perturbations and additional moon battle ephemerides. Chemical-blue rendering support exists, but a selectable chemical propulsion model is deferred.

The task breakdown below records the original delegation and is historical where superseded by this update.

## Product and constraints

A HUD-focused orbital spacecraft combat game, distributed as static files on GitHub Pages. Single-player scenarios run locally. Multiplayer initially uses a player browser as authoritative host, WebRTC data channels, and manually exchanged offers and answers. No developer-operated backend is required. STUN can assist direct connections; lack of TURN means some networks cannot connect. Later add replaceable signaling and relay providers and optionally a headless community server.

Players see their own 3D ship with an independent orbit camera. The first replaceable procedural model is named **Mock White Cat**: a long cylindrical, ribbed hull, broad circular end structures, intermediate armored rings, pale gray panels, dark recesses, and axial propulsion, inspired by the supplied reference. Do not represent it as a final production model or copy the reference screenshot into the game UI.

## Rules to preserve

- Fusion thrust and railgun emissions reveal ships. Once acquired, sensors maintain tracks, subject to signal travel time. EMP temporarily disables sensors and breaks firm tracks into estimates; uncertainty accounts for possible unseen thrust. Detection after recovery can reacquire contacts.
- Each railgun shot configures dispersion, breakup delay, and fragment size. Fine fragments give coverage and external-system damage; medium and large penetrate hulls and damage internals. Fixed projectile mass constrains fragment count.
- Ballistic flight time and incoming threat countdowns matter. Distinguish predicted interception/closest approach from guaranteed impact.
- Missiles ultimately support conventional explosive, nuclear, and EMP payloads. Destroyed ships produce local nuclear damage and broad EMP effects. These are intended game rules, not claims of exact real-world weapon behavior.
- Acceleration magnitude and duration build pilot strain and can cause blackout. Coasting preserves velocity. Gravity affects ships and projectiles.
- The sky should ultimately use catalog star positions and packaged Solar System ephemerides. Explicitly label any prototype approximation.

## Architecture and delegation boundaries

1. **Simulation owner:** pure simulation module, double-precision state, fixed simulation clock, gravity and numerical integration, thrust, projectile propagation and swept hit checks, pilot strain, damage, sensor observations. No renderer dependencies. Seed random behavior where practical. Tests for orbital stability, projectile crossing, sensor blackout, strain and damage.
2. **Rendering owner:** Babylon.js scene, camera-relative coordinates, lighting, procedural Mock White Cat and replacement-model interface, thruster effects, sky and nearby objects. Render snapshots; never make rendering authoritative for hits.
3. **HUD/gameplay owner:** full-screen responsive game view, ship status, target track/estimate, relative range and speed, interception ETA, shot configuration, controls/help, pause/restart and scenario selection. Prevent shortcuts while typing in fields.
4. **Networking owner:** transport boundary, non-trickle ICE offer/answer exchange, complete candidate gathering, per-guest connection, protocol/version validation, disconnect state, host snapshots and guest inputs. Send only permitted sensor information to guests. Host is trusted; host departure ends the initial match. No embedded relay secrets.
5. **Scenario/astronomy owner:** data-driven initial states, objectives and AI; training and duel scenarios; catalog/ephemeris assets with attribution and reproducible preparation. Keep astronomical coordinate frames, units and epoch explicit.
6. **Integration owner:** static build with relative base path, GitHub Pages instructions, tests/build/browser checks, performance measurements and honest limitations documentation.

Integration contract: SI units internally; explicit simulation seconds; simulation state independent from render state; commands contain player identity and sequence; renderer/HUD consume snapshots and observations. Network protocol must use the same simulation rules as local mode. Start with a modular implementation; add worker/WASM optimization only after profiling demonstrates need.

## Milestone 1: first working prototype (delegated to GPT-6.1 Sol)

Deliver a runnable local static web app, preferably TypeScript + Babylon.js + Vite, with:

- A visible, replaceable Mock White Cat procedural ship, orbit/zoom camera, sun lighting and star background.
- Playable training and AI duel scenarios with restart and clear controls.
- A real gravity-based orbital starting state (at least a documented central-body approximation), thrust/coasting and pilot strain/blackout.
- Configurable railgun shots with travel time, breakup/dispersion/fragment classes and meaningful collision/damage behavior; bounded fragment counts and documented approximations.
- Firm sensor tracks, EMP blackout/uncertainty and reacquisition; an accessible way to exercise EMP in training.
- HUD showing own status, enemy contact/estimate, thrust, weapon settings and incoming-threat ETA.
- Working manual WebRTC host/join for a basic two-player duel if feasible within the initial implementation; validate it with two clients, not just buttons. If integration fails, report the specific blocker and keep it explicitly incomplete.
- Conventional/nuclear/EMP missiles where feasible; otherwise preserve extension points and clearly defer them to milestone 2 rather than present decorative nonfunctional controls.
- Meaningful simulation tests, successful production build, browser smoke test where available, README with launch/deployment instructions and known limitations.

Acceptance: launch instructions work; no app-blocking console errors; own ship is visible; camera and thrust work; shots can damage an opponent; EMP changes tracks; restarting resets state; production output requires no application server. Report measured checks, not assumed performance.

## Milestone 2: complete combat and networking

Add all missile payloads, ship-destruction nuclear/EMP cascade, component penetration and external sensor damage, robust trajectory estimates and time-delayed observation histories. Expand multiplayer to several guests, bandwidth limits, reconnection/error UX and optional managed/community signaling and TURN. Test filtered observations and host authority. Add scenario objectives and AI that operates on observations.

## Milestone 3: astronomical fidelity and performance

### First astronomy increment (requested November 27, 2026)

Default epoch: March 14, 2100 at 00:00 UTC (Pi Day). Default testing location: a circular orbit around Europa, with Jupiter and the Galilean moons positioned for the selected date. Allow the player to choose UTC date, central body, orbit altitude and orbital placement. Preserve setup across restart; host-selected environment travels in multiplayer snapshots. Use a vendored numerical astronomy library for local date-driven positions, with documented validity and approximation limits. Retain the distinction between astronomical body positions, simplified local gravity, illustrative surface artwork and star-catalog accuracy. An alignment-date search is optional future work and requires a defined observer and alignment metric; do not invent a special date.

Package catalog stars and ephemerides, implement consistent reference frames and relevant-body gravity, validate conservation/error under coast and thrust, refine apparent celestial size and phase. Profile worst-case fragment workloads and HUD frame times on named target hardware. Use cloud bounds and targeted collision processing before increasing fragment counts; label statistical damage if adopted. Introduce workers or Rust/WASM only with benchmark evidence.

## Milestone 4: production assets and distribution

### Planet and major-moon visual catalog

Replace colored placeholder spheres with reusable, sourced visual models. Initial coverage: eight planets; Earth's Moon; Phobos and Deimos; Io, Europa, Ganymede, Callisto; Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Iapetus, Hyperion; Miranda, Ariel, Umbriel, Titania, Oberon; Triton and Proteus. This is a defined initial major-moon roster, not every known satellite.

Prefer locally bundled NASA/JPL/USGS mapped imagery, retaining source attribution and coverage limitations. Surface appearance, body shape, cloud/haze layers, and ring geometry are independent components. Gas giants use oblate shapes; small irregular moons need explicitly approximate shapes until surveyed meshes are incorporated. Mosaics, false color, inferred/unmapped regions, static clouds and approximate poles must not be described as exact contemporary appearance. Bound texture sizes and load detailed assets only when relevant to preserve responsiveness.

Make the complete catalog inspectable independently from combat, so a visual model does not falsely imply validated orbital support. Existing selectable ephemeris bodies should use the same visual factory. Extend battle locations for additional moons only when their motion and reference frames are implemented and validated. Verify bundled file coverage, source/license manifest, static build copying and rendering lifecycle.

Replace Mock White Cat through its model interface, add authored module layouts, LODs, sound and damage effects. Automate GitHub Pages build/deployment when a repository and publication are authorized. Keep an installable/static distribution option. Consider native packaging or community headless server only if measured needs justify them.

## Work coordination

The first builder owns implementation files and may assign disjoint modules to additional GPT-6.1 Sol agents if useful. Root owns this plan, integration review and final reporting. Avoid concurrent edits to shared entry points/package files; agree module interfaces before parallel work. Record actual implementation status and remaining work in README or an implementation status file.


## Completed reliability pass — 2026-12-01

Match debrief/rematch, fair tactical AI and saved difficulty, seeded full-match balance harness, numerical long orbital interception, Moon insertion and parent tides, delta snapshots/smoothing/manual reconnection, tutorial lifecycle fixes, HUD warning decluttering, bounded remote controls and CPU optimization are implemented. See IMPLEMENTATION_STATUS.md for measured validation and remaining external/data limitations. The local static build remains the delivery target; server infrastructure is optional.
