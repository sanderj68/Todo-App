# MyDay

A personal task management app, designed to keep planning calm and clear.

## Run locally

This first app shell uses plain HTML, CSS, and JavaScript, so it needs no package install or build step. Open `index.html` in a browser, or serve this folder with any static file server.

## Current app shell

- Responsive Today screen with a quiet empty state.
- Bottom navigation for Today, Rota, Deadline, Waiting, and Scheduled.
- Add Task dialog available from every view, with Schedule, Repeat, Complete by, and Whenever actions.
- Tasks are placed in the Scheduled, Repeating, Deadlines, or Waiting folder based on the chosen action.
- Repeating tasks can be daily, weekly on selected days, monthly, yearly, or every chosen number of days/weeks.
- Today suggests scheduled tasks for today, repeating tasks due today, the nearest deadline within 14 days, then up to two waiting tasks (six suggestions maximum).
- Today suggestions can be removed for the day or replaced with another eligible task from the same folder.
- Unfinished scheduled and deadline tasks move back to Waiting after their date passes.
- Start with Repeating, Scheduled, Waiting, and Deadlines folders; create additional named folders.
- Tasks and folders persist in this browser using local storage.

Local storage is limited to the current browser and device; it does not sync between devices. `assets/myday-app-icon-suggestion.png` is an icon concept and is not connected to the app yet.
