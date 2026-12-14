---
title: "My wife likes jachnun more than AI"
date: 2026-12-03T09:00:00+02:00
description: "A path-traced heaven of jachnun, built entirely in Python by an AI agent over a week of evenings, and what I learned by asking it how."
tags: ["3d", "ai", "blender"]
draft: true
---

We were eating jachnun, and I wanted to show my wife something I'd made with AI on the computer. She said she would look only if it made something to do with jachnun. So I promised to build her a digital heaven of jachnun.

That is the whole origin story. The rest of this post is about how it got built, because I didn't build it in any usual sense. I described it to Claude Code, lent it my laptop's GPU, and spent a week asking it questions and telling it what looked wrong. I learned more about 3D rendering from those questions than from anything I'd read before.

The rules I set: hyper-realism comes first, the food comes before the scenery, and the only foods allowed in heaven are the ones that belong on the plate. Jachnun, haminados eggs, schug and blended tomato.

## Everything is code

My first question, a few days in, was how any of this works. I assumed the agent was generating images, or turning photos from the internet into 3D models. Neither. Every object in the scene is a Python program.

The pipeline is Blender, driven entirely from scripts with no one touching the interface. A script builds the geometry with numpy, assigns materials made of shader nodes, places lights and a camera, and asks Cycles, Blender's path tracer, to render it on the GPU. Path tracing simulates light bouncing around the scene, so realism comes from getting the shapes and materials physically right, not from painting effects on.

The jachnun is the clearest example. The agent looked up how it is made and modelled the process rather than the look. The dough is stretched paper-thin, buttered, folded into a strip and rolled up from the short end, then baked overnight packed against its neighbours. So the mesh is one continuous spiral sheet, lofted along the roll:

```python
r_in = R0 * rng.uniform(0.07, 0.13)
pitch = (R0 - r_in) / turns
# Sheet thickness (a few fused buttered plies) wanders slowly along the sheet.
thick = pitch * 0.8 * (1 + 0.16 * _fbm(pn[0], theta / 5.0, 0.5, 3))
# Gaps between layers: mostly fused, opened wide in a few places where the bake separated them.
gn = _fbm(pn[1], theta / 2.2, 3.7, 3)
gapness = np.exp(2.2 * gn)
gap = pitch * 0.14 * gapness / gapness.mean()
```

Because the layers are real geometry, the cut end shows them without any texture trickery. The light finds the gaps between turns by itself:

![A jachnun cut across the middle, showing the spiral of flaky layers](cut.jpg)

Each point on the mesh also carries a few numbers for the shader: how exposed it is to the oven, how close to a cut end, which layer it belongs to. The crust's colour, the caramel between the turns and the butter gloss are all driven by those.

## Realism came from naming what was wrong

The first roll was pale pink and looked like a sausage. The next ones were better, and I told the agent they looked like hot dogs. The next morning I told it flatly that the jachnun was not hyper-realistic.

That short, blunt feedback worked better than I expected, as long as it named a failure the agent could reason about. "Hot dog" meant the proportions and the smooth skin were wrong. It went back to reference photos and studied the shape: stubby, bent, flattened where it was pressed against the pot, its ends domed where the outer turns curl over, a crumpled papery outer sheet with a ragged free edge. Left to right: the first attempt, the hot-dog stage, and the current roll.

![Three renders of a jachnun roll: a pale pink first attempt, a glossy brown roll shaped like a hot dog, and the current golden, crumpled roll half unrolled](evolution.jpg)

What I learned: an agent is very good at fixing a problem once it knows what the problem is, and fairly poor at noticing that something looks fake. I was the eyes. It did everything else.

## The heaven

![Looking down the nave of cloud pillars, with rivers of tomato and schug leading to the altar pot](nave.jpg)

The scene is a nave of cloud pillars under a low golden sun, with a river of blended tomato and a river of schug flowing from an altar where a traditional aluminium pot sits packed with jachnun and eggs. A camera flies down the nave, circles the pot and drifts in over its rim.

Each element was its own small study, rendered on its own until it looked right: the eggs modelled on photographs of haminados, peeled halves included; the pot's telescoping lid; the clouds as real volumes, which is what makes them glow when the sun is behind them.

## Rendering is a budget

My next question was how long each render took. That turned out to be the most important question of the project.

The first frame of the full flythrough, at 1080p and 64 samples, took 20 minutes. 625 frames would have taken more than a week of GPU time, and nobody had noticed because nobody had asked. The agent then measured where the time went. Volumes dominated: the clouds and the haze between the camera and everything else. The fixes were mostly giving up things the eye can't see:

- 1600×900 at 32 samples, upscaled when encoded. At 32 and 64 samples the frames looked the same.
- A uniform haze instead of a noisy one, which the renderer can sample far more cheaply.
- Fewer glossy and transmission bounces, and a looser adaptive threshold for the flight than for stills.

That brought it to under 4 minutes a frame. Some ideas didn't pay. Baking each cloud into a voxel grid saved only 15% and turned the clouds into blurry brown smoke.

The other change was to how we worked. I asked for previews before any long render: a still, a 3-second clip, and a strip of frames across the flight. Watching those, we wrote down 25 issues in a file and fixed them one by one. My favourite: the schug river rendered white. The agent tested and ruled out the clear coat, the haze, the cloud floor and the normals before it found the real cause. Seen at a grazing angle from the camera, the river's ordinary specular reflection was mirroring the bright sky. With specular turned down to a hint, the green came back.

## Sharing a laptop with a two-day render

The full render runs on my everyday laptop, which also runs a Windows VM that takes over the GPU. So the agent built the render into a polite background job: a systemd timer starts it every night at 23:00 and it stops at 08:00. It renders at idle priority, capped at half a CPU core. It steps aside when anything else wants the GPU and waits when memory runs low. Every frame is a separate file, so stopping costs at most the frame in progress, and it picks up from the first missing frame.

The first full render, 22 seconds and 529 frames, took about 33 GPU hours spread over several nights. Then I asked for more time on the pot: "giving us time to savor the beautiful work". The agent extended the flight to 46 seconds with a slow orbit around the pot. It left every camera key before 22 seconds untouched, so the first 418 frames carried over and only the new ending had to render.

## Unrolling

Watching the orbit, I realised that all the work on the inside of the rolls was hidden. I eat jachnun by cutting it in half across the middle, so you see the rolls. People who grew up with it peel it open, unrolling it. So the pot now has a roll cut in half, and one roll that unrolls itself while the camera circles.

![The view into the pot at the end of the flight: an unrolled sheet draped over the rolls, and a cut half showing its spiral](pot.jpg)

The unroll is the same mesh code with one more parameter: how many turns have peeled off. The roll rolls away like a carpet and lays its sheet down behind it. Each point remembers where it sat on the closed roll, so the crust's texture moves with the dough instead of sliding over it. The motion has a speed profile: it eases into rolling, slows as friction wins, and rocks a hair past its resting point before settling back. In the pot, the sheet drapes over the rolls beneath it. The agent casts rays straight down to measure the bumpy ground and lets the soft sheet sag between the ridges.

I asked for fast motion studies before any of this went near the full render. The first ones looked good, and then I noticed the sheet was absurdly long. A real jachnun has a dozen or more thin turns, so unrolling a turn barely shrinks it, and the sheet comes out many times longer than the roll is wide. On camera that reads as wrong. The fix was to give the unrolling roll fewer, thicker turns, so it visibly slims as it lays out:

<video src="unroll.mp4" controls muted loop playsinline style="width:100%;border-radius:8px;margin:1.5em 0"></video>

## What I learned

- **Ask how things work.** "Are the meshes in Python?" and "show me the code" taught me more than any tutorial. The agent explains its own pipeline well when asked.
- **Ask what things cost.** The single question "how long does this take?" turned a render of more than a week into about a day and a half of GPU time.
- **Be the eyes.** The agent fixes what it is told is wrong and catches plenty in previews, but the judgements that mattered most came from looking: hot dog, not realistic, too long.
- **Preview before committing.** Cheap clips and contact sheets before every long render. A preview costs minutes. A mistake in the full render costs days.
- **Model the process, not the picture.** The jachnun looks real because the code follows how jachnun is made, and the light does the rest.

<!-- TODO: closing line on my wife's verdict, and the final flythrough video once it has rendered. -->
