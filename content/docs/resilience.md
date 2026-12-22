---
title: Resilience
description: What the items do when the connection, the order of events or a colleague gets in the way.
---

::demo

The state of a run depends on its events and on nothing else. The same events give the same state, whatever order they arrive in and however often. A test replays recorded runs with events repeated, reordered and cut off, over reloads, and compares the end with an undisturbed run.

## The connection drops

The screen keeps what it has and says "Reconnecting". The run's clocks stop at the last moment it was known to be running, because nobody knows what happened after.

The first try comes after about half a second. Each failure doubles the wait, up to 15 seconds. The waits are spread at random, so a restart of your server does not bring everybody back at once. "Connect now" skips the wait. When the stream is back, it starts after the last event that was applied.

## An event arrives twice

The second copy changes nothing. Your server may send an event again whenever it is not sure.

## An event is missing

Events after a gap are held back, and the screen says which one it waits for. Nothing is applied out of order. If the event does not arrive within three seconds, the stream is opened again and asks for it.

## The page is reloaded in the middle of a tool call

The run goes on without the page. The new page asks for the events after the ones it has stored, or for all of them, and shows the call where it is now. [Keep a run through a refresh](/docs/event-stream#keep-a-run-through-a-refresh) shows how to store them.

## A retry fails or works

Every attempt stays in the call with its time and its error. The next attempt has a countdown, and the timeline draws the wait apart from the work.

## Somebody else decides first

The card never shows an outcome that this browser only asked for. It says "Approved" when the event says so. If a colleague was faster, the card says who, and if your answer crossed theirs, it says that too.

A click sends one decision. More clicks do nothing until it has failed. A failed one can be sent again.

## What your server has to do

- Number the events of a run 1, 2, 3 without a gap, and keep them for as long as somebody may open the run.
- Send the events after a given number when asked, then the new ones, with none lost between the two.
- Accept the same decision twice. A request can reach you and its answer can still get lost.
- Decide by its own clock whether an approval has expired. The countdown in the browser is only as good as the computer's clock.
- Check who may approve. The buttons are not a permission check.

## Limits

- Times come from your server and the running clock from the browser. If the two disagree, the time of an open step is off by the difference. Finished steps are not affected.
- An approval is asked for before the first attempt of a call. One that is asked for between two attempts is ignored.
- If a decision was accepted and its event never comes, the card waits. A reload lets you decide again.
