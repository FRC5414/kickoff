# Chief Delphi research: main scoring genres and what a kickoff tool needs

Researched 2027-01-01 for a launch tester and a reach tester (kickoff January 9, 2027).

How to read this:
- A link after a claim means it came from that Chief Delphi post.
- Everything marked (M) is from memory, not checked. All game dimensions in the genre table are (M). Check them against the official manuals before putting any of them in the tool as presets.
- 45 requests were made. Threads were read in part (first posts and most liked), so "not found" means not found in what was read.

## 1. Genres of main scoring action, 2011 to 2026

All years and numbers here are (M) unless a link is given.

| Genre | Years (main action) | Numbers needed in the first 48 hours (M, approximate) |
|---|---|---|
| Ball into a high goal that drops in from the top | 2022 upper HUB, 2026 HUB, 2017 high boiler (secondary for most) | 2022: rim about 104 in, 48 in across. 2026: top edge about 72 in, opening about 42 in across. Release height, typical shot distance |
| Ball into a wall opening | 2012 hoops (rim with backboard), 2014, 2016 high goal, 2020 and 2021 power port | 2020: outer port center about 98 in, 30 in wide; inner port 13 in, about 29 in behind the outer. Outer width 2 ft 6 in against a 13 in inner target is confirmed: [post](https://www.chiefdelphi.com/t/371888/1). 2012: hoops about 28, 61, 98 in, 18 in rim |
| Disc or ring through a slot | 2013 disc, 2024 speaker | 2024: lower lip about 78 in, opening about 41 in wide, overhanging hood about 18 in out. 2013: high slot about 104 in, 54 x 12 in. Shot distance and angle range |
| Piece placed on a peg or branch at a height | 2011 tubes, 2017 gears (one low height), 2019 hatches, 2023 cones, 2025 coral | 2011: about 30, 67, 104 in (center pegs about 7 in higher). 2019 hatch: 19, 47, 75 in. 2023 cone: 34, 46 in. 2025: about 18, 32, 48, 72 in. Also horizontal setback from the bumper and extension limit |
| Piece placed on a shelf or into a port | 2019 cargo, 2023 cubes | 2019 cargo ports: about 27.5, 55.5, 83.5 in. 2023 shelves: about 23.5, 35.5 in |
| Piece dropped over an edge, into a bin or onto a platform | 2018 switch and scale, 2025 NET (secondary) | 2018: switch fence about 19 in, scale plate about 48 to 72 in depending on tilt. 2025 NET: roughly 74 to 88 in |
| Stacking | 2015 totes | Tote height about 12 in, stack of 6, plus a bin on top, about 6 to 7 ft total |
| Passing or feeding across the field | 2014 assists, 2024, 2026 | Distance to throw, allowed peak height (obstacles, structures), landing zone |

2018 community note: on the scale, reach was lower than in some earlier "high goal" games such as 2011, which pushed some toward a cascade elevator: [post](https://www.chiefdelphi.com/t/161837/3).

## 2. What people calculated and argued about at kickoff

### 2020: inner port vs outer port
- Expected points math, not trajectory, decided it for many. One worked example concluded the inner shooter would have to be very inaccurate before aiming outer wins, because misses on the inner often still score outer: [post](https://www.chiefdelphi.com/t/371888/6).
- Others preferred the big target to save line-up time and cycle faster: [post](https://www.chiefdelphi.com/t/371888/1). Inner was called "nice to have": [post](https://www.chiefdelphi.com/t/371888/4).
- Inner needs a specific trajectory that many outer shots never have (entry path through two openings): [post](https://www.chiefdelphi.com/t/372359/8).
- Alliance partners shooting at once interfere with inner shots: [post](https://www.chiefdelphi.com/t/371888/10).
- Where to shoot from, including the trench: [thread](https://www.chiefdelphi.com/t/370023).

### 2022: fender vs tarmac, hood
- 4099 compared upper and lower HUB robot types and found upper much higher scoring: [post](https://www.chiefdelphi.com/t/398376/3). Their kickoff design plan was to shoot from the fender: [post](https://www.chiefdelphi.com/t/398376/6).
- 6328 treated "tarmac" as about one robot length off the fender, preferred fender or tarmac over "anywhere" (teams end up at a few preset spots anyway), and noted tarmac lets you shoot from behind robots: [post](https://www.chiefdelphi.com/t/398645/8). Their variables list included release angle, velocity, compression, variable hood.

### 2024: speaker from where, angle range
- A typical first day plan: must have is scoring leaning on the subwoofer; nice to have is shooting from the podium or stage zone: [6838 strategy guide](https://www.chiefdelphi.com/t/447670/3).
- A few days later the same team called variable distance shooting near essential, and used the arm pivot for both distance shots and the AMP, with the zero position as a subwoofer backup shot: [post](https://www.chiefdelphi.com/t/447670/12).
- Single or double sided flywheel consistency was an early test topic: [thread](https://www.chiefdelphi.com/t/449249) (title and preview only).
- Specific podium or wing pivot angle calculations: not found in what was read.

### 2026: HUB shots and passing
- The question was "how do we get angle, RPM and distance with no shooter built". Advice: calculators are napkin estimates, use AMBCalc trajectory for angle and exit speed, then ReCalc flywheel for power and recovery time at your target balls per second: [post](https://www.chiefdelphi.com/t/511291/3). A simple hooded flywheel with about 0.5 in compression gets better data than math: [post](https://www.chiefdelphi.com/t/511291/2).
- 5924 shared a Desmos 3D calculator with 8 inputs: launcher X and Y relative to the HUB, launch height, speed, angle, heading, and it drew the path with rough drag and flight time: [post](https://www.chiefdelphi.com/t/511353/1). Replies asked to see passing shots all the way to the floor ([post](https://www.chiefdelphi.com/t/511353/2)), which part of the ball launch height is measured to ([post](https://www.chiefdelphi.com/t/511353/4)), and what the units are ([post](https://www.chiefdelphi.com/t/511353/7)).
- Infinite angle and speed pairs work at a given distance; which to pick: [thread](https://www.chiefdelphi.com/t/512331). Answers: test and build a distance lookup table ([post](https://www.chiefdelphi.com/t/512331/3)), or hold RPM and vary hood ([post](https://www.chiefdelphi.com/t/512331/4)).
- Other 2026 tools: [shoot while moving visualizer](https://www.chiefdelphi.com/t/511490), [mid air fuel collisions](https://www.chiefdelphi.com/t/512598) (titles and previews only).
- A dedicated 2026 passing argument: not found.

### 2023: reaching the top row
- Spectrum 3847, priority list: shelf pickup sits just above mid cone height, and top is only about 1 ft higher and 1 ft further out than mid: [post](https://www.chiefdelphi.com/t/420801/10).
- Their favored sketch was a slanted elevator plus a slider, using the cone's own length to reduce needed extension: [post](https://www.chiefdelphi.com/t/420801/18). Tilted elevators from 2018 were cited as prior art.
- So the useful outputs were: height AND forward reach at each node, against the extension limit.

### 2025: L4, NET, end effector
- "Is L4 worth it", mostly about elevator complexity: [thread](https://www.chiefdelphi.com/t/478730). Points raised: an elevator that reaches L4 can also reach the NET ([post](https://www.chiefdelphi.com/t/478730/12)); from a 3.5 ft start height two stages should be enough ([post](https://www.chiefdelphi.com/t/478730/14)).
- "How many stages for L4" and confusion over what counts as a stage: fixed frame does not count, the carriage inside may or may not: [thread](https://www.chiefdelphi.com/t/482011/14).
- NET value was argued by match points and denial: [post](https://www.chiefdelphi.com/t/482048/3). One early tester found NET shots far easier than a free throw: [post](https://www.chiefdelphi.com/t/482048/10).
- End effector angle calculations for L4: not found in what was read.

### 2019 and 2018
- 2019: early threads were elevator vs low robot ([thread](https://www.chiefdelphi.com/t/338250)) and stacking two single stage kits into a two stage lift ([thread](https://www.chiefdelphi.com/t/339699)) (previews only). L4 vs 2019 points comparison: 2019 paid the same at every level: [post](https://www.chiefdelphi.com/t/478730/6).
- 2018: arm vs elevator. Elevator keeps motors low and reduces tipping ([post](https://www.chiefdelphi.com/t/161837/2)); with an arm you must choose pivot height and handle end weight ([post](https://www.chiefdelphi.com/t/161837/3)); fast arms make robots unstable ([post](https://www.chiefdelphi.com/t/161837/5)).

### Shared calculators and what students found useful
- [AMB Robotics Calculator 2.0](https://www.chiefdelphi.com/t/527474/1) (released December 2026, ambcalc.com): projectile tool asks "which question are you answering" (height at a distance, distance at a height, or speed and angle to hit a target), marks which fields to fill, writes the answer as a sentence, explains why a shot fails, supports drag and an obstacle with clearance, saves as a link, works on phones. Its mechanism tool covers elevator and arm: gear ratio, travel time, current limit warnings, feedforward starting values.
- [2019 trajectory analysis spreadsheet](https://www.chiefdelphi.com/t/364567/1): plots every angle and speed pair as clean, rim or miss given ball and goal size; adds your angle and speed error; picks the highest percentage shot. Key finding: if speed is repeatable, one shot is best; if angle is the weak part, a slower higher shot is better. This is the most useful idea for "how accurate must we be".
- ReCalc flywheel and shooter tools, see [post](https://www.chiefdelphi.com/t/511291/2).
- A dedicated multi stage elevator reach calculator (heights by stage count) was not found in the searches run. People used parametric CAD: [post](https://www.chiefdelphi.com/t/482011/4).

## 3. What tools get wrong or leave out

- Flywheel exit speed: calculators derived from the 2012 846 whitepaper (including ReCalc) assume energy and momentum are conserved, and do not model double flywheel or hood roller shooters or the ball's starting speed: [2026 analysis](https://www.chiefdelphi.com/t/520270/1). It names slip and compression as likely the largest missing effects ([post](https://www.chiefdelphi.com/t/520270/6)), with a chart showing much less ball energy at good compression than the ideal model predicts.
- Real exit speed is lower than the wheel surface speed suggests: [post](https://www.chiefdelphi.com/t/511291/7). The "about half for a hooded single flywheel" rule of thumb is (M).
- Drag and Magnus (backspin lift): the 2019 spreadsheet states it ignores both ([post](https://www.chiefdelphi.com/t/364567/1)); the 2026 Desmos drag is "super rough" ([post](https://www.chiefdelphi.com/t/511353/1)).
- Error model: the 2019 sheet assumes errors spread evenly, not normally, and a fixed chance for rim hits ([post](https://www.chiefdelphi.com/t/364567/1)).
- Analysis is the easy part; holding angle and speed repeatable, with game piece variation, is the hard part: [post](https://www.chiefdelphi.com/t/364567/3).
- Entry path: flat shots can miss a recessed or small inner target: [post](https://www.chiefdelphi.com/t/372359/8).
- Defense, line-up time and cycle time change which target is worth it: [2020](https://www.chiefdelphi.com/t/371888/1), [2022](https://www.chiefdelphi.com/t/398645/8).
- Unclear definitions: units and where release height is measured ([post](https://www.chiefdelphi.com/t/511353/4)); what counts as an elevator stage ([post](https://www.chiefdelphi.com/t/482011/10)).
- (M) Also commonly missed in reach tools: stage overlap eats travel, the starting height limit caps stage length, the carriage and end effector offset add or subtract height, and tipping when extended. Shooting while moving changes the needed angle and speed.

## 4. 2027 speculation (SPECULATION ONLY, nothing confirmed)

- Main thread: [2027 Game Predictions: "BIOCORE" Presented by Haas](https://www.chiefdelphi.com/t/519808) (663 posts, only the first page read, mostly jokes). Ideas seen there: a sorting game where pieces go to matching goals ([post 2](https://www.chiefdelphi.com/t/519808/2)); a pick and place game where pieces must be oriented and clicked together ([post 8](https://www.chiefdelphi.com/t/519808/8)); foam football shaped "seeds" that you plant ([post 9](https://www.chiefdelphi.com/t/519808/9)).
- [2358's 2027 build blog](https://www.chiefdelphi.com/t/525643/6): noticed seed and seedbank references in the teaser and the shape of the yellow part of the logo, and ran off season R&D with an ellipsoid (football or seed shaped) piece in mind, which would not roll or bounce evenly and would need orientation handling.
- So the guesses point to pick and place or planting, possibly with an odd shaped piece. This is weak evidence. Build both testers and do not assume a ball.

## 5. Features and presets to have ready

1. Goal types as presets, not games only: top entry hopper, wall opening, recessed inner target behind an opening, slot with overhang, plus a custom goal (height, width, depth, setback).
2. Piece presets with editable diameter or length and weight: ball, disc or ring (different aerodynamics, allow "lift" factor), custom.
3. Accuracy view: error inputs for angle and speed, a clean / rim / miss map, best shot for those errors, and the allowed error as plus or minus degrees and percent speed.
4. A field distance view: hit chance against distance, with named spots (touching the goal, a few robot lengths back, custom) and "one fixed angle and speed covers distances from A to B".
5. "What must be true" solver in both directions: give distance get speed and angle; give a fixed hood get distances. State a failure reason in a sentence.
6. Expected points: two targets, two accuracies, cycle times, bounce out to the lower target (the 2020 argument).
7. Reach tester: target list with height AND setback; elevator stages, overlap, starting height, tilt angle, arm or slider on the carriage, end effector length and angle, extension and height limits with clear pass or fail per target. Presets for 2018, 2019, 2023, 2025 levels.
8. Honesty and usability: exit speed as an input with an editable efficiency factor (not hidden from RPM), drag on or off, units shown on every field, a drawing of where release height and stage are measured, phone friendly, shareable link.

Also useful: a passing mode (land on the floor at a distance under a peak height limit).
