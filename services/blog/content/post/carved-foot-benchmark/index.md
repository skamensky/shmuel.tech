---
title: "The carved-foot benchmark"
date: 2026-11-30T08:00:00+02:00
description: "One wooden foot, 129 phone photos, and a standing test of how close an AI model can get to something you can't tell from the real thing."
tags: ["benchmark", "ai", "3d"]
draft: false
---

There is a small wooden foot on my desk. Someone carved it by hand, with a bowl hollowed out where the ankle would be. It is about 18 cm long and it is the least practical object I own.

It is also our benchmark of models. The task is always the same: here are the photos I took of the foot, now rebuild it in 3D so well that a person can't tell the result from the real thing. No new photos, no scanner, no help from me beyond answering questions.

The current result is below. It is not the best it could be, and I'll say exactly where it falls short. We will keep running the same task on future models to track how they improve and how close they get to realism. Eventually I think the foot will be indistinguishable from a video of the real one.

## The current result

Drag to turn it, scroll or pinch to zoom, and use the buttons for set views.

<div style="position:relative;aspect-ratio:16/10;background:#1a1714 url(desk.jpg) center/cover;border-radius:8px;overflow:hidden;margin:1.5em 0">
  <iframe src="/foot/" title="The carved foot in 3D" loading="lazy" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>
</div>

[Open it full screen](/foot/). The foot is the model's work. So is the room: I asked for a home coding desk with the foot as the one decorative object, and the laptop, lamp, plant and oak grain are all generated in code.

## What the model was given

129 phone photos, taken over two days in October 2026 on a bedsheet and on a tiled floor, with a tape measure in some of them for scale. Nothing was shot for the purpose of 3D scanning: the lighting changes, some shots are blurry, and whole sides of the foot never appear. Here are six of them.

![Six of the reference photos of the carved wooden foot](references.jpg)

The rules:

- Only the photos that already exist. I'm not taking more.
- Realism beats exactness. Where the photos don't show a surface, the model fills it in the way a carver would have finished it, and that's fine as long as the eye can't tell.
- One photo is locked away and never used for fitting. It is the final exam.

## Which one is the photo?

In each pair, one picture is a real photo and the other is the model rendered from the same camera position and pasted into the same background. Click the one you think is real.

<div id="blind"></div>
<p id="blind-score" style="font-weight:600"></p>
<style>
  #blind .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 6px; }
  #blind button { padding: 0; border: 3px solid transparent; border-radius: 6px; background: none; cursor: pointer; overflow: hidden; line-height: 0; }
  #blind img { width: 100%; height: auto; display: block; margin: 0; }
  #blind button.real { border-color: #2e8b57; }
  #blind button.fake { border-color: #c0392b; }
  #blind p { margin: 0 0 22px; min-height: 1.5em; font-size: .9em; }
</style>
<script>
  (() => {
    const real = ["a", "b", "b", "a", "b", "a"], box = document.getElementById("blind"), score = document.getElementById("blind-score");
    let right = 0, done = 0;
    real.forEach((r, i) => {
      const row = document.createElement("div"), note = document.createElement("p"); row.className = "pair";
      for (const s of "ab") {
        const b = document.createElement("button"), img = new Image();
        img.src = `pair${i + 1}${s}.jpg`; img.loading = "lazy"; img.width = 640; img.height = 462;
        img.alt = `Pair ${i + 1}, picture ${s === "a" ? "one" : "two"}`; b.append(img); row.append(b);
        b.onclick = () => {
          if (row.dataset.done) return; row.dataset.done = 1; done++;
          [...row.children].forEach((x, j) => x.className = "ab"[j] === r ? "real" : "fake");
          if (s === r) right++;
          note.textContent = s === r ? "Right. That one is the photo." : "That one is the model. The photo is the one outlined in green.";
          score.textContent = `${right} of ${done} right` + (done === real.length ? ". Guessing blind gets you 3." : "");
        };
      }
      box.append(row, note);
    });
  })();
</script>

If you got most of them, that's the honest state of things. The shape holds up. The colour and the fine grain are what give it away.

## The final exam

The locked-away photo is a close shot along the toes, an angle the model never saw. After everything was finished, the model was rendered from that camera and compared.

![The held-back photo, the model rendered into it, and both outlines overlaid](exam.jpg)

65 of 67 matched points landed in the right place, off by about 2 pixels on average, and the two outlines overlap by 82 %. The toes came out too flat on top in this run. That was fixed afterwards, which also means the exam has now been seen and the next model gets a different held-back photo.

## Codex did a worse job

In October I gave the same photos and the same goal to OpenAI's Codex and to Claude Code. These are the models each one produced, shown raw under the same neutral light from the same two angles, next to where Claude is now.

![Three models side by side: Codex in October, Claude in October, Claude in November](compare.jpg)

Codex's best attempt is a pale lump with fanned ridges where the toes should be, and no measured size. Claude's October model is recognisably the foot, with a bowl, five toes and wood colour, but soft. The November model has separate toes, knife grooves between them and tendon ridges. Its raw colour is too orange; the viewer above darkens it to the walnut brown of the real thing.

## How it was done

The first attempt, in October, was a long chain of small fixes on top of a shaky start. At the end of November we threw it away and started again from the photos. This is the second attempt, start to finish, over two days.

1. **Agree the goal.** Existing photos only, realism over exactness, fill the gaps like a carver.
2. **Sort the photos.** A table of every photo, and a rough outline of the foot in each.
3. **Find the same spots across photos.** Learned feature matching, trying each photo at four rotations because phones don't record which way is up reliably.
4. **Work out where each camera was.** Solved separately for each photo session, since the foot was moved between them.
5. **Get the real size from the tape measure.** 17.9 × 8.4 × 6.1 cm.
6. **Build the shape.** Several methods were tried against each other. The winner is a hybrid: measured surface where the photos overlap well, and the outline-carved volume where they don't.
7. **Finish the guessed parts as sanded wood.** The sole and the inside walls were barely photographed, so they are rebuilt smooth rather than left lumpy.
8. **Sharpen what a carver would have cut.** Gaps between the toes, knife grooves, rounded tendon ridges.
9. **Paint it from the photos.** Colour is taken from the photos after solving for the room's light, so the shading in the photos isn't baked into the wood.
10. **Give it a satin finish**, like oiled wood, not plastic.
11. **Package it.** 300,000 triangles and 4K textures, plus a lighter version for phones.
12. **Test it blind**, with the pairs above.
13. **Sit the final exam** on the held-back photo.
14. **Put it on a desk** in the viewer at the top of this page.

I wrote none of the code. My part was taking the photos, saying what I wanted, and saying "the colour is off, it should be a darker, richer brown" when it was.

## Where it falls short today

- **Colour.** Under the room light of the photos, the model reads more orange-red than the real wood. This is the main tell in the blind test.
- **Grain.** The real foot has fine pores and tool marks that a phone photo only half captures. The model's surface is cleaner than the real one.
- **Guessed surfaces.** The sole and parts of the bowl wall are invented. They look plausible, and they are not measurements.
- **Lighting in the browser.** The viewer runs in real time on your device. It is good, and it is not the light transport of a camera.

## How we'll keep score

Each new model gets the same photos, the same three rules and a fresh held-back photo. I'll record three things: how often people pick the real photo in the blind pairs (50 % means they can't tell), the outline overlap on the held-back photo, and how much steering it needed from me.

The end state is a clip of the foot turning on the desk that nobody can tell from a video of the real one. We are not there. This page is where the progress will be recorded.
