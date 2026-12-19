<p align="center"><img src="icon.png" width="128" alt="Bully Billy: a white box with a black screen and a green pixel smile"></p>

# Bully Billy

A little robot that lives in your phone. Billy is a white box with a monitor face and two wobbly legs: toss your phone, spin it, catch it, shake it or drop it on the bed, and he reacts the moment it happens, with his voice, his face and his whole body.

Play it in the browser: **https://bullybilly.vercel.app**

## How to play

1. Hold your phone flat, screen up, and press **Play**. Billy gets up.
2. Flick the phone up and spin it, then catch it.
3. See which trick you landed. Land them in a row for a combo.

Shake the phone and he babbles. Tap the back of an upright phone twice and he burps. Hit him too hard and he goes ragdoll. To quit, pull the plug out of the socket in the corner.

## What's in it

- Motion read straight from the phone's sensors, flowing into sound and picture as it happens
- Tricks named from how far and which way the phone turned, with combos, levels, quests and an index of 70 tricks
- Pixel faces, inverse-kinematics legs and a ragdoll fall
- Willy, Billy's evil brother, as a second skin
- A 30-second clip of your motion you can save after something cool happens
- Works offline once loaded; an Android app wraps the same page

Nothing you do leaves your phone unless you share a recording or a clip yourself.

## Run it locally

No build step. Serve the folder over HTTPS or `localhost` (motion sensors need a secure page) and open `index.html`. Tests run with `node test.mjs`.

## Credits

Billy's voice is edited from Dani2's Billy gameplay recording; see `voice/credits.txt`. The live-voice technique follows lightsaber.js by aike (MIT). Anton font under the SIL Open Font License (`OFL.txt`).
