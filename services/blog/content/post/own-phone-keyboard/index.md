---
title: "The phone I own, part 3: my own keyboard, mostly for the clipboard"
date: 2026-12-14T07:20:00+02:00
description: "Android lets only the keyboard read the clipboard in the background, so I wrote a Hebrew and English keyboard. Now every copy reaches my laptop and nothing I've copied is ever lost."
tags: ["android", "personal-cloud", "keyboard", "clipboard", "hebrew"]
categories: ["The phone I own"]
draft: true
---

*Part 3 of [The phone I own](/post/own-phone/).*

I wanted one thing: copy on the phone, paste on the laptop, and the other way around. Since Android 10, only two kinds of apps can read the clipboard: the app in front, and the default keyboard. So to get a shared clipboard, I had to write a keyboard.

## The clipboard

- **Every copy is kept**, forever, from both the phone and the laptop. There are no pins, tags or sensitive-item filters. It's a messy history, and search makes it usable.
- **Search is local**, SQLite full-text, and it draws as you type however long the history gets. The design target was 100,000 items and more.
- **Phone to laptop and back.** A copy is a row in my backend. The other device hears it over Supabase Realtime and takes it. On the laptop, a small service bridges it into CopyQ. A copy made with no network waits and goes later.

## The keyboard, since I had to write one

If it's going to be my only keyboard, it has to be good in two languages:

- **Hebrew and English**, with the Hebrew layout matching my laptop's.
- **Wrong-layout rescue.** Text typed on the wrong layout ("akuo") gets a suggestion in the other language ("שלום").
- **Hebrew prediction that understands prefixes**: ו, ה, ב, כ, ל, מ, ש attached to a word.
- **A personal dictionary that remembers names**, including family names, which Gboard never managed. It was seeded from my own WhatsApp history, by a cheap model pass that pulled out names and my own phrases, and it syncs so a reinstall keeps it.
- **One-time codes from my inbox**, offered right in the suggestion strip.
- **Spoken punctuation** in Hebrew and English, and an AI rewrite (fix it, shorten it, translate it).
- **A programmer row**: Esc, Tab, Ctrl, Alt and arrows, sent as real key events, so Ctrl+C works in a terminal on the phone.
- **Haptics off by default**, because I don't like them.

## Everything I type

Here is where trusting myself matters most. The keyboard keeps a searchable log of what I type, synced to my backend, except in incognito. An app for strangers must never do that. For me it's a search box over everything I've written on my phone.

## Agents can type too

The keyboard also has a remote input API, reachable over my tailnet. An agent can type into whatever field is focused, send key combinations, and read the field's text. It's a cheaper version of physical-keyboard support, and it means an agent can finish a form on my phone without me.

<!-- TODO before publishing: confirm the WhatsApp-seeded dictionary and the remote input API shipped (both are in KEYBOARD.md; only the other features were seen in the code). -->
