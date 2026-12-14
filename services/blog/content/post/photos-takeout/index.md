---
title: "Photos and places, part 1: 62,611 photos and an overbuilt pipeline"
date: 2026-12-14T08:00:00+02:00
description: "Getting a decade of Google Photos out through Takeout, deduplicating it, embedding it, deciding which photos are worth reading, and then switching it all off."
tags: ["photos", "embeddings", "ocr", "gcp"]
categories: ["Photos and places"]
draft: true
---

*This is the first of three posts about my photos and places: the archive (this one), [the photos on my phone that any agent can now read](/post/photos-live/), and [my own location timeline](/post/photos-location/).*

Google Photos is good at finding a beach or a dog. It's bad at the thing I actually need: *the photo of that form I signed, the one with the account number on it.* Half my photos are documents, receipts, whiteboards and screens, and what matters in them is the text.

So I took everything out.

## Getting it out

Google Takeout hands you your library as a pile of ZIP files, each photo with a JSON sidecar holding the metadata Google kept separately. I unpacked them on a temporary cloud VM with a 500 GB disk, hashed every file, and stored each unique photo once in a private bucket, with a preview and its full EXIF.

The result: 82,940 sidecars and 62,611 unique photos. I skipped videos.

## Embeddings, on my own GPU

To search by meaning ("a receipt", "a kid's drawing") I embedded every photo with SigLIP 2, on my laptop's GPU. At its peak it did about 13,000 photos an hour, and 61,864 got a vector.

## Which photos are worth reading?

Running OCR on all 62,000 photos would have been slow and mostly wasted. So a cheap classifier went first and sorted them, at about 72,000 photos an hour:

| | Photos |
|---|---|
| Text worth reading | 9,111 (15%) |
| Incidental text (a sign in the background) | 27,265 |
| Code on a screen | 1,794 |
| No text | 16,530 |
| Unsure | 6,376 |

Only the first group went to OCR. Some went through Google Cloud Vision, and most went through a small Go runner that had a model read each photo on my existing subscription rather than a paid API.

## A UI, then switching it off

I built a photo-first interface on top: a timeline, an explore view, search, and a page for reviewing OCR results. It ran from my small personal VM, with a CPU text model answering searches.

It worked, and it cost almost nothing: about $1.31 in transfer, plus $8.50 a month for the extra disk while it lasted. But it was a separate app, and I never opened it. What I actually wanted was to ask an agent, in the chat I already use, "find the photo of…". So at the end of November I archived the disks and retired the pipeline.

That's [part 2](/post/photos-live/).

<!-- TODO before publishing: no real photos or OCR samples; screenshots of the UI only with harmless photos. -->
