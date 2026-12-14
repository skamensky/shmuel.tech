---
title: "The phone I own, part 4: I talk, and things happen"
date: 2026-12-14T07:30:00+02:00
description: "Every recording on my phone is uploaded and transcribed, and a small router turns what I said into actions, with approval for anything destructive."
tags: ["android", "personal-cloud", "voice", "agents"]
categories: ["The phone I own", "How agents run my life"]
draft: true
---

*Part 4 of [The phone I own](/post/own-phone/).*

Personal Cloud started here. In August it was called Recording Sync, and it did one thing: upload my voice recordings so I'd stop losing them.

## Every recording, from any recorder

The app doesn't care which app made a recording. It watches Android's shared media index for anything that is a recording, whether it's from my own recorder, the phone's recorder or the call recorder, and queues it as soon as it's finished. Uploads are resumable in 5 MB chunks, so a long recording on bad reception picks up where it stopped. A recording counts as uploaded only when the server confirms every byte.

Recording in the app itself runs as a foreground service, so it keeps going with the screen off.

## Transcribed, then routed

Short recordings, under three minutes by default, are transcribed automatically. Then a small tool-calling router reads the transcript and decides whether it's an instruction. "Add milk to the shopping list" adds milk to the shopping list. Ordinary dictation stays a transcript.

The router doesn't have a hard-coded idea of lists. It asks which lists exist before it adds anything, so a new list works without a code change.

## Approval for anything destructive

Deleting a list is the kind of thing I don't want a mis-heard sentence to do. Destructive actions stop and wait in an Approvals inbox in the app, with Approve and Reject side by side. The decision is stored before anything resumes, on a queue in Postgres, so a closed app or a dropped connection never loses it.

## Where this went next

This was the seed of everything since. The recordings, then texts and calls, then notifications, the clipboard, photos and location: each one is the same move. Take something the phone already has, put it in my own backend, and let my agents use it. The agents that do the most with it now are [radar](/post/radar/) and [my personal MCP](/post/agents-run-my-home/).
