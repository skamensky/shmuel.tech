---
title: "My chatbot runs my house now"
date: 2026-12-14T09:00:00+02:00
description: "A robot vacuum, a heater, a water heater and a camera, driven from ChatGPT and Claude through open-source reverse-engineered libraries and one MCP. About eleven hours, mostly overnight."
tags: ["home-automation", "mcp", "agents", "reverse-engineering"]
categories: ["How agents run my life"]
draft: true
---

One evening I wrote myself a note: let agents control the devices at home. Start the vacuum when I leave the house, that kind of thing. I added that it would probably need reverse-engineered APIs, because none of these vendors want you anywhere near their devices without their app.

I started on it that night at about ten. By half past midnight there was a working skill an agent could use on my laptop. By nine the next morning I could do all of it from ChatGPT or Claude on my phone. It took about eleven hours and ten commits, and I wrote almost none of the code myself.

## What's in the house

- **A Roborock Saros 20 robot vacuum and mop.** It has named rooms, a camera, a speaker, and a remote-drive mode, like a toy car.
- **An Electra heater** that runs on Smart Life, which is Tuya underneath.
- **A Tuya smart switch on the water heater.** It reports live power draw. The first time an agent switched it off, the heater was pulling 2,865 W.
- **A TP-Link Tapo C210 camera** with pan and tilt. It has no SD card, so it records nothing.

Four brands and four apps, and none of them offer an API for something like this.

## Standing on other people's reverse engineering

All of it rests on community libraries written by people who took the official apps apart:

- [python-roborock](https://github.com/Python-roborock/python-roborock) for the vacuum: the cloud for logging in, local TCP for everything else.
- [tinytuya](https://github.com/jasonacox/tinytuya) for Tuya's local protocol, so the heater and the water heater are controlled over the LAN rather than through Tuya's cloud.
- [tuya-device-sharing-sdk](https://github.com/tuya/tuya-device-sharing-sdk), the same QR login Home Assistant uses, just to get the local keys out.
- [python-kasa](https://github.com/python-kasa/python-kasa) for the Tapo camera, with snapshots over RTSP through ffmpeg.
- [go2rtc](https://github.com/AlexxIT/go2rtc), whose `roborock://` source pulls the robot's WebRTC video, signalled over Roborock's MQTT.

All of it sits in one Python script of about 800 lines, run with `uv`. Every command prints one JSON object, so it's easy for an agent to read. The keys come from my secrets store at run time and never sit in a file.

## Things that went wrong, and how the agent got around them

**It logged into Roborock by reading my email.** Roborock signs you in with a code by email. The agent asked for a code, then read my Gmail itself to find the six digits. I didn't touch it.

**Smart Life's QR code.** The Tuya login shows a QR code that you're supposed to scan with the Smart Life app. That's hard to do when the code is on the same phone. The fix was for the agent to send me the QR code as an image, which I scanned from the gallery.

**The video PIN.** The robot's camera wants a PIN. I told the agent the PIN "is like an M". It worked out that I meant a pattern on a 1–9 keypad, and got it right on the first try.

**Rate limits.** Roborock's cloud started refusing us. The library's cache wasn't saving, so every run logged in again from scratch. A small JSON cache of our own fixed that.

**"Remote viewing active."** Whenever the camera is on, the robot announces it out loud. It's a privacy feature and you can't turn it off. At first it said it before every photo. Now one stream stays open for the whole session and closes after two idle minutes, so it says it once.

**The silent speaker.** I wanted the robot to talk. It only opens its speaker if audio was asked for when the stream started. After several failed attempts, the fix that worked keeps one audio back-channel open from the start of the session. The speech is OpenAI's TTS, normalized for loudness because the speaker is quiet.

## Find my dog and say good morning

This was the test I really wanted. I asked the agent to find my dog and say good morning.

It drove the robot off the dock, through the living room and down the hallway, one photo at a time: look, decide, move, look again. Turns overshoot by about 30%, and the robot won't turn at all while it's docked, so there was a lot of correcting along the way. It never found the dog. But watching a language model steer a vacuum around my house by looking at photos was worth the whole night.

## From the chatbot to the device

I already have a personal MCP server, a Supabase Edge Function that I sign in to once from any client. It carries my WhatsApp, my lists, my files and a shell. I didn't want a new connector, so I added two tools to it, `home` and `robot`.

The path from a chat message to the vacuum:

1. ChatGPT or Claude calls the MCP tool. It is signed in with OAuth.
2. The Edge Function opens an SSH connection, with a pinned host key and an encrypted payload, to my small personal VM in the cloud.
3. The VM forwards the call over Tailscale to my laptop, which is at home on the same Wi-Fi as the devices.
4. The laptop runs the script, which talks to the device over the LAN.
5. Photos come back inline in the chat.

If the laptop isn't home, the tool just says the home is offline. Everything an agent needs to know (rooms, modes, suction levels, defaults) is written into the tool descriptions, so the model never has to call a tool just to list options. And a call has to finish within Supabase's 150-second limit, which shaped how the robot's sessions work.

The first real job: the corridor, vacuum only, four minutes, 4.2 m². The first time I turned the heater on from my phone, it was through ChatGPT.

## What's next

The note I started from said "start the vacuum when I leave the house". That part isn't done. It needs the phone to know where I am, and that's a separate project: location awareness in my phone app, which will get its own post.

<!-- TODO before publishing: no photos from the robot or camera (they show the inside of the house); never print the PIN, keys, device IDs, room names or the dog's name. -->
