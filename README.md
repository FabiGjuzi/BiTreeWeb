# BiTreeWeb

A browser version of **BiTree**, an endless one-thumb arcade game that was first released for Android and iOS in 2017. A ball falls down a binary tree. At every node the player chooses the left or the right branch. The branch with the bigger number gives more points, and a branch that ends in a zero ends the run.

The original was built in C# with Unity3D by QuBitzz. This project reimplements its rules from the original source as a single HTML file that runs in any modern browser, on phones and on desktops, with no build step and no dependencies.

## How to play

1. The ball drops into the top circle.
2. As soon as the ball is in a circle, the two branches below it show their numbers. Choose a side.
3. The ball travels down the chosen branch. When it arrives, the next two branches appear and you choose again.
4. A zero ends the run, and so does waiting too long, because the ball falls through the circle.

The game speeds up as you progress and stops speeding up at a fixed maximum, so long runs stay playable.

| Input | Action |
| --- | --- |
| Swipe left or right | Choose a branch |
| Tap the left or right half of the screen | Choose a branch |
| Arrow keys or `A` / `D` | Choose a branch |
| `Enter` or `Space` | Play, or restart on the end screen |

A choice made in the last fraction of a second before the ball reaches a circle is applied the moment the circle appears.

## Rules carried over from the original

These come from the Unity scripts of the original game.

- Every number is between 0 and 9. The first pair of numbers is generated from a 9.
- Each new number is generated from the number the ball just took: it goes up by one with 30 % probability, down by one with 55 % probability and down by two with 15 % probability, and it is then limited to the range 0 to 9.
- A pair is never `0` and `0`, so there is always a safe branch, and the two numbers are placed on the left and right at random.
- Taking a branch adds its number to the score, multiplied by the multiplier of the selected ball.
- At the end of a run the player earns `floor(score / (25 × multiplier))` coins.
- There are eight balls. The standard ball is free with a multiplier of x1.0. The other seven (red, summer, candy, rainbow, football, poker, basketball) cost 200 coins each, give x1.1 and come with their own background colors and pulse effect.

## What differs from the original

- The speed rises by 2.5 % of the starting speed per circle and is capped at 1.7 times the starting speed, which it reaches after about 28 circles. The original increased gravity without a limit.
- The next two branches are generated when the ball reaches a circle, not when the player chooses it.
- The ball art is drawn in code, and the sounds are generated with the Web Audio API.
- Ads, Google Play Games and Game Center are not included. The best score and the coins are stored in the browser (`localStorage`), with an in-memory fallback when storage is blocked.
- Sharing copies the score to the clipboard.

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
node tests/logic.test.js
```

An end-to-end test plays the game in headless Chrome and checks that branches stay hidden until the ball arrives, that the speed rises and stops at the cap, and that an early key press is applied on arrival.

```sh
pip install playwright
python3 tests/e2e.py /path/to/chrome
```

## Project layout

```
index.html          the whole game (markup, styles and script)
tests/logic.test.js unit tests for the game rules
tests/e2e.py        automated playthrough in headless Chrome
package.json        defines `npm test`
```

The pure game rules sit between the `//#LOGIC-START` and `//#LOGIC-END` markers in `index.html`, which is how the tests load them.

## Credits

BiTree was created by QuBitzz. This repository is a web port of that game.
