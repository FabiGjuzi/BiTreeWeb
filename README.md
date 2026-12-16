# BiTreeWeb

A browser version of **BiTree**, an endless one-thumb arcade game that was first released for Android and iOS in 2017. A ball falls down a binary tree. At every node the player chooses the left or the right branch. The branch with the bigger number gives more points, and a branch that ends in a zero ends the run.

The original was built in C# with Unity3D by QuBitzz. This project reimplements its rules from the original source as a single HTML file that runs in any modern browser, on phones and on desktops, with no build step and no dependencies.

## How to play

1. The ball drops towards the top circle. The two branches below that circle are already on screen, so you can choose a side while the ball is still dropping.
2. The ball travels down the chosen branch.
3. As soon as the ball has left the circle it came from, the two branches below the circle it is heading for appear, and you can choose one right away, before the ball is inside that circle. The choice is shown with a cyan ring and is used the moment the ball arrives. Nothing deeper than that pair is shown.
4. A zero ends the run, and so does waiting too long, because the ball falls through the circle.

The game speeds up as you progress and stops speeding up at a fixed maximum, so long runs stay playable.

| Input | Action |
| --- | --- |
| Swipe left or right | Choose a branch |
| Tap the left or right half of the screen | Choose a branch |
| Arrow keys or `A` / `D` | Choose a branch |
| `Enter` or `Space` | Play, or restart on the end screen |

A choice is kept as soon as the numbers it refers to are on screen, so it is applied the moment the ball arrives. A press made before the numbers appear counts only if it is made within 0.15 seconds of the ball arriving.

## Rules carried over from the original

These come from the Unity scripts of the original game.

- Every number is between 0 and 9, and a branch that ends in a zero ends the run.
- Taking a branch adds its number to the score, multiplied by the multiplier of the selected ball.
- At the end of a run the player earns `floor(score / (25 × multiplier))` coins.
- There are eight balls. The standard ball is free with a multiplier of x1.0. The other seven (red, summer, candy, rainbow, football, poker, basketball) cost 200 coins each, give x1.1 and come with their own background colors and pulse effect.

## How the numbers are generated

This replaces the random-walk rule of the original game, which did not depend on which branch the player chose.

- When the player takes the **higher** number of a pair, the pair under that circle holds numbers that are **equal or higher** than the circle's value, up to 9. A tie counts as the higher number.
- When the player takes the **lower** number, the pair under that circle holds numbers that are **equal or lower** than the circle's value, down to 0.
- Each number in a pair is 0, 1 or 2 steps away from the circle's value in that direction, with odds of 20 %, 45 % and 35 %. No number is ever more than 2 away from the circle's value.
- The two numbers of a pair always differ, so there is always a real choice and a pair is never `0` and `0`.
- At the top of the range there is no number higher than 9, so a 9 after a higher pick is paired with an 8 or a 7 (equally likely), never with another 9.
- The first pair is generated as if the ball had taken the higher number of a 7, so it holds numbers from 7 to 9.

As a result, always taking the higher number never meets a zero (it ends up choosing between a 9 and an 8 or a 7), and always taking the lower number reaches a zero within nine picks. A player who took a lower number can recover by taking the higher number of the next pair.

## What differs from the original

- The speed rises by 2.5 % of the starting speed per circle and is capped at 1.7 times the starting speed, which it reaches after about 28 circles. The original increased gravity without a limit.
- The two branches under a chosen circle are generated when the ball has left the previous circle and is heading for the chosen one, not at the instant of the swipe. The first pair is shown from the start, and the player can pick from any pair that is on screen without waiting for the ball.
- The camera centers on the circles that are on screen, and starts moving when the player chooses, so new circles are never pushed against the screen edge.
- The ball art is drawn in code, and the sounds are generated with the Web Audio API.
- Ads, Google Play Games and Game Center are not included. The best score and the coins are stored in the browser (`localStorage`), with an in-memory fallback when storage is blocked.
- Sharing copies the score to the clipboard.

## Screens

- **Phones and tablets** use the whole screen: the game fills the visible area exactly, follows the browser toolbars as they appear and hide, respects notches and rounded corners, and rotates cleanly. Held sideways, the game stays full height in a centered column, and the menu switches to a compact layout.
- **Desktop** keeps a 520 px wide game column in the middle of the window.
- The canvas is drawn at the screen's pixel density (up to 3x), so it stays sharp on high-resolution phones.

## Run it

Open `index.html` in a browser. To serve it from a local web server instead:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

The only external request is the Comfortaa font from Google Fonts. The game falls back to a system font when it is offline.

## Tests

The rules are tested without a browser:

```sh
npm run test:logic
```

An end-to-end test plays the game in headless Chrome. It checks that the pair under a circle follows the player's pick, that the first pair is visible from the start, that the next pair appears after the ball has left its previous circle and before it reaches the chosen one, that an early pick is applied on arrival, that no shown circle is cut off by the screen edge, and that the speed rises and stops at the cap. It needs `npm install` once and a Chrome or Chromium binary.

```sh
npm install
npm run test:e2e -- /path/to/chrome
```

A layout test opens the game on emulated phones (portrait, landscape, small), a tablet and a desktop window, and checks that the game fills the screen, that the canvas is sharp, that nothing scrolls, and that menu items fit without overlapping.

```sh
npm run test:layout -- /path/to/chrome
```

`npm test` runs all three.

## Project layout

```
index.html          the whole game (markup, styles and script)
tests/logic.test.js unit tests for the game rules
tests/layout.mjs    screen-fit checks on phone, tablet and desktop sizes
tests/e2e.mjs       automated playthrough in headless Chrome
package.json        defines `npm test`; the only dependency is playwright-core, for the e2e test
```

The pure game rules sit between the `//#LOGIC-START` and `//#LOGIC-END` markers in `index.html`, which is how the tests load them.

## Credits

BiTree was created by QuBitzz. This repository is a web port of that game.
