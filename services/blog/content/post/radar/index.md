---
title: "radar: one list of everything that needs me"
date: 2026-12-14T10:00:00+02:00
description: "A daemon on my laptop reads my WhatsApp, mail, texts, calls, calendar and bank notices, keeps one case per matter, says what I owe, and gives me a button that does it."
tags: ["radar", "agents", "llm", "productivity"]
categories: ["How agents run my life"]
draft: true
---

Things that need me arrive everywhere: WhatsApp, email, a text, a missed call, a calendar invitation, a notice from the bank. Each app has its own unread count, and none of them knows that the email, the WhatsApp message and the missed call are all about the same thing.

radar is my answer to that. It's a personal inbox, but not of messages: of *matters*. Each matter is one case. radar reads everything coming in, decides whether it actually needs me, tells me in one line what I owe, and usually gives me a button that does it.

## What it reads

A daemon on my laptop watches:

- **WhatsApp**, through a read-only client on my personal VM. The message store never leaves the VM.
- **Texts, phone calls (with transcripts), voice notes and photos from my phone**, which my phone app forwards to my personal Supabase.
- **Gmail.**
- **Bank notices**, from a daily automated check.

Calendar, contacts and my agents' chats are context only. They help radar understand a case but never open one.

## Cases, not messages

A case has a short title, why it's there, what I owe, a priority, a due time, and its history. Twelve mails about one failing build are one case, not twelve. A nightly pass reads the whole list and merges what belongs together. Cases that are parts of one bigger matter (a long bureaucratic process, say) are joined into a *track*.

Every verdict is one of: needs me, later, waiting on someone else, FYI, noise, or resolved. Most of what comes in is noise, and most of radar's value is in confidently putting it there. Out of about 340 cases so far, more than two thirds were filtered out without my ever looking at them.

Every change to a case is recorded with who made it (me, the model, an agent) and what it replaced, so anything can be undone.

## The judge

When a conversation changes, radar waits 75 seconds for it to settle, then has a model read the whole case once. It runs `claude -p` with a JSON schema, on my Claude subscription rather than an API key.

What the model knows about my taste is in one plain-English file, about 350 lines long. "Social conversation is not a case" is one of the rules. To change radar's taste, I edit the file.

Some things don't need a model at all. If the last message in a conversation is my reply, the ball is in their court, and that's a plain fact.

## Rules, in my own words

When radar gets something wrong, I don't edit a prompt. I tell it, in plain words: *ignore these*, *always treat that as work*. A model writes the rule out precisely, it takes effect immediately, and radar reads every open case again under the new rule. The backlog the rule covers clears by itself.

Every night radar also goes over the decisions I made that day and suggests rules I didn't state, along with changes to how much it does on its own and changes to the app itself.

## Buttons that do the thing

The part I use most is the buttons. A button says exactly what will happen, for example *Reply on WhatsApp: "Running ten minutes late"*, and pressing it does exactly that. There are buttons for replying by email or WhatsApp, adding a calendar event or inviting someone to one, accepting an invitation, moving or deleting an event, setting a reminder, checking the bank now, and starting an agent.

Sends wait five seconds with an Undo. Nothing is ever sent from a notification. Recipients are matched only by exact number or address, never by a fuzzy guess at a name.

A few days in I decided I trusted it. Now when I say plainly "tell her I'm late" or "move the dentist to Thursday at five", radar just does it, and shows it under "radar did" instead of offering me a button.

## Agents are just workers

Some things take more than a message: find the document, compare the quotes, look up the account. For those, a button starts an agent: an ordinary Claude Code session, one per case, running in the background on my laptop. I can open it from the Claude app on my phone, talk to it, and it goes to sleep when idle.

The design rule I kept repeating was that radar is not agent-centric. The case is the thing. Agents are workers it sends.

There is also one line I can talk into, called **Tell**. A small fast model decides in about a second whether what I said is a search, a new case, an instruction about an existing case, a rule, or an improvement to radar itself.

## radar builds radar

An improvement to the app is a case like any other. When I accept one, or dictate one from my phone, an agent goes and builds it in radar's own repository. A good part of radar was written that way, from my phone.

## Two screens, one machine

The laptop does all the work, and SQLite on the laptop is the source of truth. There are two clients on top of it:

- **A desktop window**, Qt Quick hosted by Python.
- **A native Android app** in Kotlin and Compose. It draws from a local copy with no spinner, wakes on a push that carries no content, and has live dictation in Hebrew and English on every field.

The phone UI was designed on the web first. A design agent applied my voice and text notes live, about 25 versions in one day, and that evening the result was ported to the native app.

Underneath both is a CLI. Every behaviour is a command with `--json`, and the windows are thin layers over it. The rule was always: add the command first, then the button. That's also why agents can work with radar as easily as I can.

## Numbers

- First commit on December 9, 2026. 143 commits in the first five days, all written with agents.
- About 15,000 lines of Python, 46 QML files, 68 test files.
- A judge reading costs about 12 cents of subscription usage. On a busy day radar uses a large share of my weekly Claude subscription, and most of that goes to the agents and to radar improving itself, not to the judge.

<!-- TODO before publishing: no real cases, people, banks or amounts; no screenshots with real data (use the test world's fake data); don't describe where the idea came from. -->
