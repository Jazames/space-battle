# Prototype validation record

2026-11-27 · Node.js 24.22.3 · Windows workspace

- Eight simulation tests passed: 600-second orbital stability, swept crossing, timed railgun damage, EMP estimate/reacquisition, strain blackout, hidden target hull, hidden hostile projectile snapshots, and estimate-based aim.
- A deterministic AI duel with continuous large-fragment fire ended in player victory at simulation time 6.50 seconds, own hull 18.16%. Guest perspective returned defeat correctly.
- Static distribution build succeeded. Local HTTP GET `/` returned 200.
- Headless Chrome loaded the actual app and initialized its HUD: hull 100%, firm track at 10.00 km, orbital speed 7.546 km/s. Screenshot at 1440×900 visibly verified Mock White Cat, Earth, HUD panels and weapon controls. Logarithmic material depth corrected Earth visual artifacts found during that check. Local screenshots are in `.work/smoke.png` and `.work/smoke2.png` and are not included in the distribution.
- Root's interactive Computer Use browser check could not proceed because that tool could not safely verify the current URL. Interactive keyboard/camera testing and two-client manual WebRTC remain **unverified**, not passed. The manual WebRTC implementation is present but its end-to-end connection must be checked before claiming multiplayer acceptance.
- No frame-rate/performance benchmark has been performed. No claim of production readiness is made.

Implemented scope and deferred physics/combat/networking work are detailed in README.md. PLAN.md remains owned by the coordinating agent.

## Visual model increment — 2026-11-28

- Added World Atlas inspector and shared model factory for eight planets and 22 major moons. Twenty-eight bodies have bundled maps; Earth clouds and Saturn rings bring the image count to 30. Hyperion and Proteus use explicitly illustrative procedural relief on approximate triaxial silhouettes.
- Source/rights/coverage metadata and content hashes are recorded in assets/MODEL-ASSET-MANIFEST.json. Titan is an artist atmospheric concept; several Voyager maps have significant gaps. The downloaded Hyperion USGS map was visually inspected and rejected as a runtime texture because it contains annotations; retained only in .work as a reference.
- Removed remote font imports; model assets are local and copied into the static distribution. Local server includes image MIME types.
- Added catalog coverage/hash/build tests and actual Babylon NullEngine model-construction tests covering finite geometry, Saturn ring UV bounds, crater relief and disposal. These are not screenshot or GPU-rendering tests.
- Final validation: all 22 tests passed; the test suite also built and checked the static distribution.
- New model viewer, material appearance and texture orientation remain browser-unverified. Orbital selection remains limited to bodies with implemented ephemerides.

## Date and location increment

- Default changed to Europa, 500 km altitude, 2100-03-14 00:00 UTC. Date/body/altitude/orbit-phase/inclination controls apply only on explicit insertion/restart. Host environment is included in guest snapshots; guest setup controls are disabled.
- Vendored the official Astronomy Engine v2.1.19 release. Planets, four Galilean moons and Sun update once per simulation second in EQJ. Selected-body GM/radius determine ship and projectile gravity and initial circular speed. All eight planets and four Jovian moons are selectable.
- Explicit UTC→TT conversion assumes TT−UTC = 69.184 seconds (TAI−UTC = 37 seconds without predicted future leap seconds). Default-epoch Europa comparison against the independent JPL Horizons vector is **179.846 km**; regression tolerance is 300 km. This is one epoch/body check, not a general accuracy guarantee.
- **17 tests passed** after pinning the release: previous combat regressions plus default environment, all body gravity/coast checks, date-dependent positions, orbital orientation, invalid calendar/ranges/Hill limits, ephemeris cadence, spawn direction and TT conversion. Main/renderer syntax checks and the static build passed.
- Renderer now uses right-handed EQJ coordinates, epoch Sun direction, physical body sizes, angularly faithful distant proxies, approximate Saturn rings/poles, and a default moon view toward Jupiter. Planet depth is retained when drawing ships. Procedural surface textures and star positions remain illustrative; brightness is normalized for playability. Surface collision, atmospheric drag, parent tides, oblateness and eclipses remain absent.
- No browser automation was used for this increment. **The new environment controls and rendering are not interactively browser-verified.** Earlier Earth-prototype screenshots do not validate the revised astronomy view. The existing Computer Use limitation remains, as does unverified two-client WebRTC.

## Controls, combat and astronomical visuals — 2026-11-29

- Replaced the previous movement scheme with mouse railgun aim, finite carriage/elevation rates, authored track end stops, ASDFQE attitude, C reference-frame toggle, persistent Shift/Ctrl throttle, X cutoff and Space fire. Added actual-barrel dispersion circle, illustrative fragment dots, sensor-derived prediction trails and crew strain/vision warnings.
- Loaded the authored White Cat GLB, keeping its closed flight pose and separately batching carriage, gimbal and barrel geometry for articulation. Replaced baked exhaust with animated white/orange fusion ribbons, narrowing near the nozzle and developing turbulence farther aft. Blue chemical coloring exists in the exhaust helper; fusion is the demo drive.
- Added individual swept-collision fragments, missiles, local nuclear damage, broad EMP, component penetration, destruction cascades and expiring effects after match outcome. Projectile meshes are retained by ID instead of recreated each frame.
- Added retarded-time sensor observations from history, blind estimates based on observed acceleration/gravity, and AI/missile guidance using sensor tracks only. A paired-world regression proves hidden target maneuvers do not change blind AI commands. Projectile sensing remains instantaneous while available.
- Replaced random stars with 8,920 HYG 4.1 stars. Added date-based planet axes/spin, approximate synchronous Galilean orientation and finite-Sun sphere eclipse shading. Retained map coverage and procedural-shape limitations explicitly.
- All 36 automated tests pass, including a static distribution build. Distribution includes the runtime GLB, not Blender files, video or reference renders.
- In-app browser visually verified authored ship loading, real starfield, attitude response, persistent fusion throttle and X cutoff, visible thin white/orange exhaust, new HUD and railgun cooldown. Browser console reported no warnings/errors during those checks. This was a narrow desktop preview, not a performance benchmark or a complete texture/eclipses visual audit.
- Two-client WebRTC with the new controls, chemical propulsion behavior, GPU appearance of every catalog body, and exact texture-to-meridian registration remain unverified. No claim that these checks passed is implied by the automated suite.

## Fairness, networking and validation increment — 2026-11-29

- AI inputs now pass through a copied whitelist of own-ship fields and sensor track. Added paired-world regressions changing hidden position, thrust, attitude, hull and sensors. No direct hidden target-state use was found in AI aiming or missile guidance. AI still reacts each simulation step and aims precisely; this can feel strong without an information leak.
- Fixed immediate hostile projectile observations and remote outcome/event disclosure. Hostile projectile tracks use retarded history and extrapolation, hidden destruction no longer reveals victory immediately, and AI/control termination waits for observed outcomes. History is bounded to the required current light delay with a two-second maximum.
- Added F2 local AI belief/reason view, dashed uncertainty circles, reactor health and critical component/hull warnings.
- Fixed eclipse occluder candidate selection and invalid elapsed-time input. New tests cover orientation frames, supported dates/bodies and limb-parallax candidates. Exact texture registration and GPU eclipses remain a visual audit limitation.
- Protocol v2 adds bounded chunking/reassembly, timeouts, stale callback protection, send-race handling and backpressure. Regression covers a900KB payload. Original256KB snapshot limit silently suppressed updates in fragment-heavy battles.
- Reproducible60-second CPU profile: idle mean0.065ms/p950.161ms; 1,920-projectile stress mean3.44ms/p957.00ms/max29.38ms including20Hz guest serialization. Peak snapshot522,520bytes. GPU frame rate and WAN bandwidth are not measured; heavy payload bandwidth remains material.
- Regression suite currently55 tests passes, including static build and GitHub Pages-style asset subpath resolution. Browser runtime diagnostic results are recorded separately below.

- Render diagnostics visually confirmed central-engine plume origin at60m/s² and12g, forward gun slew, and physics muzzle overlay agreement at neutral and slewed angles. Shared model scale/center are now immutable physics constants; renderer asserts model agreement. Rear-axis ribbon perspective remains an aesthetic limitation.
- Actual browser WebRTC diagnostic connected two real peers, delivered guest throttle/fire input and a900,000-character snapshot, then closed both peers. This is transport acceptance, not a full two-human match.
- Camera handler regression covers right-only activation, pointer capture, rotation, pole limits, cancellation and release. Native right-button drag cannot be synthesized by the available browser automation, so direct gesture verification remains unclaimed.
- Final integrated suite:58/58 pass, including build. Full WAN playtesting, GPU performance, exact planet texture registration and unavailable map coverage remain external validation/data limitations.

- Added delayed confirmation for remote hits, including rounds fired by the observer. Guest camera starts behind its own forward vector. Remote fire/launch pulses are retained until the host processes them; host-tab visibility is documented.

- Actual two-window game UI test: exchanged fresh manual offer/answer codes, observed HOST/GUEST LINK ACTIVE, clicked Launch missile on guest, activated host, and observed guest ammunition change12→11 after the authoritative snapshot returned. This verifies game command→host simulation→guest HUD delivery. A complete duel, held-throttle gesture and native right-drag remain outside the automated UI acceptance coverage.

## Internal damage and expanded sensors — 2026-11-29

- Added bore-calibrated local containment/manifold and finite hull geometry; moderate/coarse penetration follows actual volumes and fine impacts stay exterior. Exposed railgun and sensor clusters have their own intersections. Off-axis muzzle convergence was corrected as the old spherical hull had masked misses.
- Added2s manifold countdown,5s forced3g ejection, permanent match-long fusion outage, visible expelled plasma and0.5g chemical fallback with limited/leaking propellant. Direct containment penetration destroys the ship. Campaign six-hour servicing is metadata, not a running workshop simulation.
- Added3 pressurized compartments, isolation, reserve atmosphere,90-second engineer patches below2g, one-kit accounting, progress pause/reset, crew health and doctor stabilization. Power, cooling, structure, communications, attitude, weapons and propellant failures have functional effects.
- Added6 exterior clusters/72 instruments across visible, IR, UV, radio, microwave, radar/lidar and high-energy bands. Historical spectral evidence, accumulation, cadence, field of view, channel priorities, precision uncertainty and bearing-only contacts use the shared sensor model. No hard-radiation precision tracking of an ordinary coasting hull.
- Browser observed Systems dialog during real combat and verified isolation. Diagnostic browser observed pending1.983s→ejecting3g with orange plume→offline0g; breach pressure100→93%; repair kits4→3 and0 open breaches with repressurization; forward cluster0/12 and total60/72 instruments online. No observed UI exceptions in those checks.
-82 automated tests passed after integration, including containment/fine immunity, ejection timing, uninterruptible emergency burn, chemical fallback, cylinder boundaries, kit/pause/repressurization rules, sensor coverage and retained AI fairness.

- Final performance rerun with expanded systems:1,920 peak projectiles,4.85ms mean/11.16ms p95/17.76ms maximum CPU step including20Hz snapshot serialization. Peak snapshot256,842bytes. Removed repeated trigonometry and duplicate per-frame snapshots without changing sensor rules. Final integrated suite remains82/82 passing and production build succeeded.

## Missile revision — 2026-11-30

- Added6m missile model with payload bands, tapered nose, chemical engine bell and blue plume; inert debris has no thrust. Subagent reported NullEngine finite geometry, orientation and disposal checks. Browser appearance remains unverified in this increment because the visual agent reached its usage limit.
- Added onboard retarded-observation seeker, finite45s/7g motor, earliest-reachable constant-acceleration intercept solver, and2–5s randomized perpendicular evasions on received target firing pulses. Removed AI missile launches in the demo.
- Added swept full-body missile interception, chronological comparison against ship impacts, conventional detonation versus inert nuclear/EMP failure, and non-detonating burnout/expiry. Avoided quadratic projectile scanning when no missiles are present.
-90 regression tests pass, including eight missile tests; static distribution build succeeds. Prediction approximates future target acceleration; no globally optimal orbit transfer claim.

## Contact HUD, interception and heat — 2026-11-30

- Added top orientation cards with sensor-only geometry and frozen translucent last-seen state; browser observed the card rendering.
- Added received railgun pulse markers and estimated arrival/observed closest-approach countdowns. Pulses missed while sensors are disabled do not reappear on reboot.
- Click-to-lock intercept confirmed through the browser HUD; browser firing cycled the gun and no warning/error logs were reported.
- Replaced limited fixed-point interception iteration with earliest-root solving. Five trajectory tests include actual simulated hits with both ships moving and thrusting, both zero-gravity and orbital-gravity cases.
- Added 0.25s rapid cycling, three safe cold shots, fourth-shot overheat and cooling recovery; heat is independent of general ship heat.
- Full regression suite reached 113 tests before the final missed-pulse regression refinement; final verification follows in the task report.

## Game shell — 2026-11-30

Four-item menu, saved key bindings/volume, onboard-only synthesized audio and the head-on 160 km dogfight are implemented. Browser verified menu/options display, remapped fire key persistence after reload, restored defaults, and dogfight launch at 160 km / 1.8 g without console warnings or errors. Audio event/mute logic is regression-tested; perceptual listening quality is not asserted. Nuclear effects now linger eight seconds with yellow-white materials. Full suite: 131 passing tests before final control-label cleanup.


## Playable match and reliability pass — 2026-12-01

- Added victory/defeat/draw debrief, retry/menu, host-only rematch, proper destroyed-crew accounting, and tutorial suppression.
- Integrated observer-only tactical AI with persisted difficulties, sensor-reported projectile evasion, fine missile point defense, heat hysteresis, measured-course steering and identity-dependent evasion. Seeded full matches finish in 69–74 seconds; no pre-destruction crew blackouts.
- Added shared numerical orbital intercept and Verlet integration, Moon insertion/rotation/map, and moving Earth/Jupiter differential gravity at moon locations. Independent exact-ephemeris RK4 and actual combat tests validate >90-second impacts.
- Integrated compressed delta snapshots, serialized reuse, periodic keyframes, match epochs, bounded guest movement smoothing, immediate sensor-loss transitions, bounded remote controls, and manual reconnect without discarding host state. Browser verified actual offer/answer, guest missile/host warning, ammo preservation on reconnect, and ammo reset on host restart.
- Improved tutorial prompt/stop lifecycle, actual-shot gate, draw retry, camera/effect reset, grouped railgun flash labels and bounded per-snapshot intercept cache. Browser verified tutorial attitude and weapon/system gates, debrief retry and Moon insertion; not every tutorial gesture was manually exercised end-to-end.
- Final integrated suite: 167 passing tests. Stress: 1,920 projectiles; CPU mean4.54ms/p95 10.02ms/max79.14ms including20Hz encoding. Idle mean0.25ms/p95 .68ms. Peak compressed snapshot246,768bytes. GPU frame times and WAN behavior are not established by this benchmark.
- Remaining scope: external-network/NAT and low-end-device testing; optional signaling/TURN hosting; further asset replacement where maps or shapes remain approximate; additional moon battle ephemerides; solar/other-moon tides and nonspherical gravity. Existing catalog still labels inferred, illustrative and incomplete imagery. No new server or publication was performed.

Final browser match: guest nuclear missile destroyed the host at29s, host debrief correctly showed0/4 crew; guest confirmed victory at36s after sensor reboot. Guest retry was disabled; host Fly again cleared both debriefs and restored guest nuclear ammunition to4. No browser errors reported on either peer. Final static distribution built successfully.


## Individual cold-gas thrusters — 2026-12-01

Replaced direct orientation increments with CG-based torque allocation, angular momentum integration and active braking. Geometry uses all24 authored jet positions/directions; fine-fragment hitboxes, partial health, blast damage, power/controller limits, per-jet Systems readouts and pale gas plumes are integrated. Every single-jet loss retains both directions of all three attitude axes in allocation tests; total jet/power loss preserves inertial rotation. Mass/inertia/thrust are provisional gameplay constants; default CG is now just inside the cargo/spine junction, with consistent support for offset CG. Propellant depletion and dynamic mass distribution are outside this change.


## Exhaust depth correction — 2026-12-01

The custom fusion/chemical exhaust shader now uses Babylon logarithmic depth in both vertex and fragment stages, matching planetary surfaces and ship hulls while retaining depth testing and transparent blending. Related cold-gas, sensor and explosion materials now use the same depth convention. Real WebGL regression: 3,809 visible orange pixels both with and without a distant opaque surface; foreground hull correctly reduced visibility to1,617 pixels. No shader errors. Source-only diagnostic: scripts/exhaust-depth-diagnostic.html.


## Destruction tracking and denser fragmentation — 2026-12-01

Sensor-confirmed destruction is latched per observer, displayed as DESTROYED on cards/HUD, retained through later sensor loss or card omission, and removed from intercept targeting. Every shot now splits into480 fine/120 moderate/30 coarse individually simulated shards with unchanged per-shard damage. Projectile capacity threshold increased to9000. Fragment visuals use a single instanced GPU mesh instead of per-shard mesh/draw overhead. Sustained two-gun fine-fragment CPU stress reached9600 shards (rounds already in flight can split after the firing threshold): mean21.90ms/p95 48.47ms/max107.20ms including20Hz snapshot encoding; peak snapshot1,033,689bytes, within existing2MiB chunked transport. This extreme case remains CPU-heavy; instancing reduces rendering overhead, not collision simulation cost.

## Cargo pivot, drifting explosions and spread coverage — 2026-12-01

White-hot nuclear visuals carry a copied detonation velocity; light-delay checks keep the fixed emission position. White Cat rotates about the cargo-side junction, including remote rendering and damage/muzzle transforms. Damage fixtures now transform model-space strikes into world space. Moderate fragments increased to 512 and fine to 1,536 (coarse remains 30). Seeded coverage tests exercise 1,728 hull placements/orientations per size, including footprint boundaries at 300 m/500 m diameter. These counts supersede the earlier fragmentation settings above; prior stress measurements are historical.

## Fragment performance — 2026-12-01

All physical fragments retained. Display snapshots carry a stable maximum of 96 sampled tracers per shot; missiles/rounds/debris remain visible. Sensor history and incoming threats remain unsampled. Sensor ranking caches ranges, exhausted instruments are excluded from scans, scalar sensor projection and swept collision broad phases reduce allocation, and AI avoids copying its own unused shards. Four new regressions verify stable sparse snapshots, invisible-shard core penetration, moving-target broad-phase equivalence and isolated hostile AI observations. All 188 tests passed, including static build.

3600-frame CPU stress (two guns, up to 10,752 shards, 20 Hz guest snapshot encoding): before mean 27.06 ms / p95 59.07 ms / max 241.79 ms; after mean 9.51 ms / p95 18.07 ms / max 84.28 ms. Peak encoded snapshot fell from 1,304,015 to 129,867 bytes. Timing is local and variable; this benchmark excludes GPU rendering/network transit and occasional spikes remain. PROFILE_FRAMES can shorten scripts/profile-sim.js for iteration.

## Seeded multiplayer railgun replay — 2026-12-01

Added version-1 counter-based seeded spread generation shared by authoritative fragmentation and guest replay. Shot descriptors include muzzle origin, initial/inherited velocity, firing time, dispersion, fuse delay, size/count and exact host phase anchor. Both intact rounds and fragmented shots reconstruct locally. Wire snapshots omit their per-frame positions and delta visible indices instead; empty initial checkpoints reconstruct from seed, with bounded corrections every ~2 seconds and fresh baseline support. Host damage, impacts, removals, missile state and sensor gating remain authoritative. All 194 tests pass, including build, deterministic full-shard parity, <2cm orbital replay error, delayed breakup, invisible enemy data, removals, malformed versions, failed sends, duplicates and reconnect recovery. A sensor-visible enemy shot was also serialized and decoded successfully in a local smoke check.

One-shot packet comparison over 50 updates: ~906KB seeded total snapshot traffic versus ~1,976KB position-based traffic (~54% reduction). This includes ship/system state, not just shot payload. No new live two-browser or separate-network playtest was performed for this change. Corrections and baselines intentionally prevent an unbounded replay catch-up cost.

## Projectile capacity and AI dispersion — 2026-12-01

Raised the shared firing threshold from 9,000 to 32,768 and count unsplit rounds at eventual fragment load. Replaced roughly 24m AI moderate footprints with 150–300m diameters, using bounded observed uncertainty and a flight-time maneuver allowance; atan converts footprint radius to dispersion over the post-fuse travel distance. Missile defense retains tight fine spread. Barrel alignment tolerance now respects footprint/range rather than a fixed 2mrad allowance. No hidden target state is used. All 196 tests pass, including AI damage against straight coasting/powered targets, footprint bounds, reserved capacity and static build. A 600-frame CPU stress reached 15,360 fragments: mean 15.97ms / p95 28.24ms; peak encoded snapshot 115,047 bytes. This is below the new maximum and does not certify frame rate at the full budget.

## Responsive simulation, roll camera, hull sparks and precision AI — 2026-12-01

Implemented exact swept cloud broad phase; conservative lifetime retirement accounting for ship thrust, maximum RCS force and current/future missiles; bounded linearized distant-cloud gravity with 5mm error allowance and exact near-encounter fallback; grouped distant sensor history; module-worker local/host physics with bounded queue/reset generations; and 10Hz DOM status refresh. Full fragment count and narrow-phase damage remain authoritative. Roll follows ship twist while independent pitch/yaw camera orbit is retained. Impact effects now anchor to hull-local coordinates and use a 2048-instance spark batch with 0.32s life. AI selects coarse after a stable fresh precision solution, otherwise moderate/fine as appropriate.

209 automated tests pass, including build, real worker-thread execution, queue/reset handling, Babylon ArcRotate roll geometry, spark buffer translation/limits, moving hull attachment, retirement safety and full-simulation retirement, approximate-vs-exact gravity error, near-hit parity, grouped sensors, coarse selection and existing multiplayer replay. Browser dogfight launched, advanced, took damage and paused without console errors. No new separate-network multiplayer playtest was performed.

Sequential 600-frame stress comparison at the same 15,360-fragment peak: optimizations disabled mean17.55ms/p95 31.73ms/max106.75ms; enabled mean11.37ms/p95 15.96ms/max106.07ms (roughly35% lower mean,50% lower p95). 3,477,504 fragment-steps used shared gravity. This deliberately distant-target workload retired no shots; retirement is separately regression-tested. Peak encoded snapshot grew from115,779 to212,496bytes because cloud-based sensors retain more observed tracers within their channel budget, still below transport limits. CPU benchmark excludes rendering and worker transport; rare allocation spikes remain, but physics no longer blocks the UI thread. Set DISABLE_OPTIMIZATIONS=1 and PROFILE_FRAMES for comparisons.

## Persistent free camera and killability fixes — 2026-12-02

Removed the attempted chase-camera implementation. The active flight camera preserves its orbit through right-button release and ship pitch/yaw; roll banks only the horizon around the camera’s look axis, preserving aim direction. Screen-relative steering directly rotates the nose toward the requested screen tangent; Q/E stay about the nose axis. Added heading/velocity markers and refreshed tutorial/help text.

Found and removed the Math.max(1, ...) railgun hull floor, which left disabled/core-ejected wrecks invulnerable to accumulated hull damage. Zero structure now triggers destruction. Missile contact is resolved before fragment-only equipment handling, so exposed gun/sensor/thruster impacts detonate the payload instead of silently consuming it. Optical destruction confirmation no longer requires range measurement. Bright identified destruction flashes are gated by light arrival and functional sensors, and can confirm the kill after EMP without the slow cold-target reacquisition delay.

All 219 tests pass including static build, persistent camera geometry, front/rear screen steering, nose-axis roll, velocity markers, repeated coarse cargo shots against an ejected-core dogfight opponent through victory, conventional missile finishing damage, all missile payloads on exposed equipment, and optical/light-delay/blackout destruction confirmation. Browser validation of the superseded chase view was stopped; this final change is verified by automated simulation and Babylon geometry tests, not a new live cross-network session.
