---
title: "Talking to radar"
date: 2026-12-18T11:58:00+02:00
description: "I compared real-time voice agents and gave radar a voice that can answer questions, delegate work and control my screen."
tags: ["radar", "agents", "voice", "llm"]
categories: ["How agents run my life"]
draft: true
---

I wanted to be able to talk to [radar](/post/radar/), my personal inbox, the way I'd talk to someone on the phone.

I built a little app called voice-lab to compare voice agents using the same set of tools. I measured how soon they started speaking, how soon they actually answered my question, and how quickly they stopped when I interrupted them.

In one test, OpenAI Realtime began speaking after 1.5 seconds when delegating a list lookup to another model. The answer came after 8.3 seconds. When I let the voice model call the lookup tool itself, I got the answer in 2.8 seconds. That's just one test, but it illustrates why I want the voice to handle simple things itself.

radar now lets me switch between Grok Voice, OpenAI Realtime, ElevenLabs and Cartesia. Quick lookups happen in the voice session. More involved requests go to a Claude session on my laptop, which can start background agents while we keep talking.

The voice can also control the app. I can say "show me what I'm waiting on" and it can open that list, or ask it to walk me through a case and watch it highlight each step on my screen. The conversation stays open as I move around the app, with a small bar that lets me return to it, just like a phone call.
