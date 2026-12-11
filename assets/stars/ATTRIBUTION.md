# HYG bright-star subset

Data: HYG Database v4.1 by David Nash / Astronomy Nexus. Source: https://github.com/astronexus/HYG-Database/blob/main/hyg/CURRENT/hygdata_v41.csv

Licensed CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/ . This derived data remains CC BY-SA 4.0.

Transformation: Sun excluded, catalog apparent visual magnitude <= 6.5; retain IDs, names, J2000 equatorial Cartesian positions (parsecs), velocities (parsecs/year), magnitude and B-V color. 8920 stars. No fabricated star positions. HYG may contain uncertain distances and unresolved multiple systems.

Original CSV SHA-256: d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd
Reproduce: node scripts/build-stars.js path/to/hygdata_v41.csv
