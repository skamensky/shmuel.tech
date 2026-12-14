---
title: "The phone I own, part 2: my own Phone and Messages app"
date: 2026-12-14T07:10:00+02:00
description: "Holding Android's default phone and SMS roles means every call and text reaches my agents reliably, and lets me add what the stock apps never had."
tags: ["android", "personal-cloud", "sms", "agents"]
categories: ["The phone I own", "How agents run my life"]
draft: true
---

*Part 2 of [The phone I own](/post/own-phone/).*

My agents need my texts. Mostly for two-factor codes, but also so [radar](/post/radar/) knows that the bank or the kindergarten wrote. The usual ways of getting at texts are fragile: notification access breaks when an app is killed, and reading the SMS database from another app is mostly blocked.

So I made my app the phone's default Phone and Messages app.

## The system is the queue

As the default apps, Android hands Personal Cloud every incoming text and binds it for every call. It doesn't need to be running. The system starts it.

The upload is simple on purpose. The phone's own call log and SMS store are the queue. The app only remembers the last row the server confirmed, and moves that forward only when the server says it holds everything sent. It uploads when a text arrives or is sent, a moment after a call ends, when the app opens, and every 15 minutes. Nothing is lost when the phone is offline.

Agents read the result through an owner-scoped API with their own cursors, so two agents waiting on the same code don't steal it from each other.

## Things I added because I could

Once it's your own phone app, small annoyances become a change in the code:

- **Decline with a WhatsApp.** The ringing screen has Message between Decline and Answer. A reply can go by text or by WhatsApp, through the same sender my MCP uses.
- **Remind me to call back**: in an hour, this evening, tomorrow morning. One reminder per caller, with Call, Message and Later on it.
- **Copy the code.** A text with a one-time code gets a "Copy 123456" button on its notification.
- **Send later.** Hold Send and pick a time.
- **Paste a number from anywhere.** If the clipboard holds something that looks like a number, even inside a sentence or a `tel:` link, the empty keypad offers to paste it.
- **Search across alphabets.** Typing "basman" finds the Hebrew name, and the Hebrew spelling finds the English one.
- **The whole history with a person.** A contact card shows every call and message with them, merging what's still on the phone with the older history from my backend.

## Call recording

Android gives a call's audio only to privileged apps, and silences ordinary apps' microphones during a call. There's one exception: apps with an accessibility service switched on. So Personal Cloud has an accessibility service that asks for no events and can't read the screen. It's there only to be switched on.

The catch is that the switch showing "on" doesn't mean the service is running. A force stop during an update, or a phone that kills services to save battery, leaves the switch on and the service dead, and every call after that records silence. So the app checks whether the service is actually connected when it starts and when a call begins, and tells me loudly if it isn't.

## What it took

Before building it, I had an agent survey what a modern phone and messages app does, the standard or Android interface behind each feature, and what mine had. That table is still the plan: dual SIM, conference calls, MMS, delivery reports, blocking, all through the standard Android interfaces. Voicemail and spam warnings are still missing.
