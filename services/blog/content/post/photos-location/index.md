---
title: "Photos and places, part 3: my own Google Timeline"
date: 2026-12-14T08:20:00+02:00
description: "The phone logs where I am, an hourly agent turns it into a story of visits and trips, and the battery is measured every fifteen minutes to prove it can afford it."
tags: ["location", "android", "agents"]
categories: ["Photos and places", "How agents run my life"]
draft: true
---

*Part 3 of three. [Part 1](/post/photos-takeout/), [part 2](/post/photos-live/).*

Photos have GPS, but photos are where I happened to take out my phone. I wanted the full story: where I was, how I got there, and how long I stayed. Google used to have that in Timeline, until it moved it onto the phone only. And I wanted something specific from it: when I leave the house, [the robot vacuum](/post/agents-run-my-home/) should start.

## What the phone records

Personal Cloud logs fused location, geofence crossings, activity (walking, driving), which Wi-Fi networks and Bluetooth devices it sees, and card payment notices. All of it goes to tables in my personal Supabase.

## An agent writes the story

Raw points aren't a timeline. Every hour a small, cheap model in radar reads the new points and turns stops into visits and movement into trips, with how I traveled and how confident it is. It links a card payment to the visit it happened during. When later points show it was wrong, it corrects or retires earlier entries. It also imported my old Google Timeline history.

Naming a stop goes in order: my own named places first, then the addresses of people in my Google Contacts, and only then Google Places, kept under the free 5,000 lookups a month.

The output is a private map page that looks like the old Timeline.

## Battery

A location logger nobody can afford to run is worthless, so the app measures itself every fifteen minutes: battery, temperature, CPU and wakeups. That caught a bad version early: it dropped from 51% to 45% in 28 minutes because every location fix started its own upload. The next version batches uploads into fifteen-minute windows.

<!-- TODO before publishing: final 24-hour battery numbers; no real map, places, coordinates or names; the "start the vacuum when I leave" trigger, once it works. -->
