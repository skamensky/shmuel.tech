---
title: "The phone I own, part 1: I trust myself with every permission"
date: 2026-12-14T07:00:00+02:00
description: "My own Android app is my phone, my messages, my keyboard, my clipboard, my recorder and my contacts. Because the only user is me, it can ask for everything, keep everything, and hand all of it to my agents."
tags: ["android", "personal-cloud", "agents", "privacy"]
categories: ["The phone I own", "How agents run my life"]
draft: true
---

*A series about Personal Cloud, the Android app I've built for myself since August. Part 1 is why it exists. [Part 2](/post/own-phone-calls/) is the phone and messages, [part 3](/post/own-phone-keyboard/) the keyboard and clipboard, and [part 4](/post/own-phone-recordings/) voice recordings that turn into actions. Its photos and location have [their own series](/post/photos-live/).*

Every app on a phone is built for millions of strangers. So every app is careful: it asks for as little as it can, keeps as little as it can, skips "sensitive" fields, and never lets one app see what another one has. That's right for software made for strangers.

But I'm not a stranger to myself. I'm the only user of this app, I wrote it (with agents), and I trust myself. So I took the opposite approach: ask Android for every permission that helps, keep everything, sync everything to my own backend, and let my agents read it.

## What that buys

- **It's the default Phone and Messages app.** Android hands it every call and every text directly, so my agents always see them, even if the app's process was killed. An agent waiting for a two-factor code always gets it.
- **It's the default keyboard.** Since Android 10, only the keyboard can read the clipboard in the background. So every copy on my phone lands on my laptop, and the clipboard history never expires.
- **It records calls**, using the one exception Android leaves for apps with an accessibility service switched on.
- **It copies every notification** the phone shows to my backend, so an agent can search them.
- **It uploads every recording and every photo**, and transcribes or describes them.
- **It knows where I am**, so radar can build a timeline and the house can react when I leave.

None of this would be acceptable in an app for strangers. There's no "sensitive field" filter on the keyboard, for example. Incognito is the only exception, when an app asks for it or I turn it on.

## Where it all goes

Everything lands in my personal Supabase project, under my account only. From there it reaches:

- **My agents**: Claude Code and Codex, through skills, and Claude or ChatGPT through my personal MCP.
- **[radar](/post/radar/)**, which reads my texts, calls and photos and decides what needs me.
- **My laptop**, for the clipboard.

## How it's built

- Kotlin, about 35,000 lines, in a private monorepo of my Android apps.
- It started in August as a small app that uploaded voice recordings, and grew one feature at a time, as about 360 commits. It's on release 100.
- I don't build releases in CI. The laptop builds a signed APK in about a minute and publishes it, and the app updates itself. It also installs and updates my other app, radar, and checks every APK's hash before installing.
- One rule shapes all of it: **the interface never waits on data.** The contact history, the clipboard search and the recordings list all draw what's already known in the same frame, and the rest arrives behind it.

## What Android still won't give me

Owning the app doesn't mean owning the phone. A few things are kept for the system, or for Google:

- Playing sound into a call. That rules out the phone answering for me, Pixel-style.
- RCS, which only Google Messages speaks.
- The other side's call audio, without the accessibility exception.

The next posts go through the pieces one at a time.
