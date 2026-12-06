# Camera and drive regression check

Compared the production build of PR #23 at `5a61ec1` with the same revision
plus cleanup PRs #24–#33. The browser viewport was 1194 × 834. Both builds
used identical local thermal images, radar readings, a WebSocket bridge
fixture and a controlled clock.

[![Six operating states compared side by side](camera-comparison.gif)](camera-comparison.mp4)

| Check | Result |
| --- | --- |
| Ready, thermal feed, dropped feed, Map, Drive and End Scan | All 18 pairs matched in on-screen text, accessibility state, control geometry and computed styles. |
| Camera controls | Both pictures open side by side. Each enlarges and restores on tap. Thermal detail, the calibration warning and the corner-map swap matched. |
| Presence | Camera with radar distance, radar only, no detection, movement gating, simulated radar rejection and missing sensors matched. |
| Drive and STOP | Slow and Fast sent the same WebSocket commands. Release sent one zero-speed command and then stopped transmitting. STOP sent its own command, including with the Home sheet open. |
| Other sources | The simulated and recorded sources returned matching results, including the recorded grid reveal. The baseline live feed could blank the page on incoming telemetry. Adding #30 alone fixed it. |
| Test suites | All 57 baseline and 61 combined frontend tests passed. Seven simulated bridge checks passed on each build, and all 80 radar outputs matched on 800 identical frames. |

The comparison uses simulated inputs. Physical chassis, sensor and iPad hardware were outside this run.
