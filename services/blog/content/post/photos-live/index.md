---
title: "Photos and places, part 2: every photo on my phone, readable by any agent"
date: 2026-12-14T08:10:00+02:00
description: "My phone uploads each new photo, a model describes it and transcribes every word in it, and Claude or ChatGPT can search and look at them through my personal MCP. No embeddings, and a lesson about models that quietly hide numbers."
tags: ["photos", "mcp", "ocr", "android", "agents"]
categories: ["Photos and places", "How agents run my life"]
draft: true
---

*Part 2 of three. [Part 1](/post/photos-takeout/) was the Takeout archive; [part 3](/post/photos-location/) is location.*

The archive in part 1 answered questions about the past. Most of the time I need a photo from last week: a receipt, a form someone sent me on WhatsApp, a whiteboard. And I want to ask for it in the chat I'm already in.

## From the phone

My Android app, Personal Cloud, watches the phone's photo index, including the WhatsApp folders. Each new picture is hashed so nothing is sent twice, then uploaded to a private bucket in my personal Supabase, with its folder, the app that saved it, GPS and EXIF.

## On the VM

A worker on my personal VM picks up each new photo, keeps the original and a 1568 px preview, and matches WhatsApp media by its file hash, so it knows which chat a picture came from, who sent it and what the caption said.

Then a model looks at it and writes four things: a description, the exact text in the picture, what kind of picture it is, and how many people are in it.

## No embeddings

In part 1 I embedded everything. This time I chose not to. Search is plain Postgres full-text over the description, the transcribed text, the kind, the album, the file name and the WhatsApp details. When the model has already written down every word in the picture and what it shows, full-text search finds it, and there's nothing extra to run.

## The model that hid my numbers

The first version used a small, cheap model. It looked fine until I compared its output with the originals: it had replaced ID numbers, account numbers and phone numbers with "[hidden]" and quietly skipped sections. For a search over my documents, that's a deal breaker. The numbers are the whole point.

So I tested the alternatives against the originals:

- **Claude Sonnet**, with a prompt asking for an exact transcription: one wrong letter in about 600 words, and it marks a word it can't read instead of guessing.
- **Another vendor's model**: about 40 wrong words, invented names, and once an entire made-up document.
- **Google Cloud Vision**: a second per picture and exact numbers, but it scrambled the line order on forms.

Sonnet won. The backlog was another problem: the VM managed about five photos a minute. Eight workers on my laptop, on my subscription, did about sixty. The paid batch API would have cost an estimated $150–300, so I didn't use it.

So far: every photo on the phone, and about 8,000 of the archive photos most likely to hold text.

## In the chat

My personal MCP got two new tools: `search_photos` and `get_photo`. `get_photo` returns the image itself, so the model in Claude.ai, Claude Code or Codex actually sees it, not just a description. "Find the receipt from the garage and tell me what I paid" is now one sentence.

<!-- TODO before publishing: no real photos, OCR samples, names or numbers; any example uses a made-up document. -->
