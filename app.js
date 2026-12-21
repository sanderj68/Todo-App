const dateLabel = document.querySelector('#today-date');
const pageTitle = document.querySelector('#page-title');
const taskList = document.querySelector('#task-list');
const emptyState = document.querySelector('#empty-state');
const focusCount = document.querySelector('#focus-count');
const taskDialog = document.querySelector('#task-dialog');
const taskForm = document.querySelector('#task-form');
const titleInput = document.querySelector('#task-title');
const folderDialog = document.querySelector('#folder-dialog');
const folderForm = document.querySelector('#folder-form');
const folderNameInput = document.querySelector('#folder-name');
const folderFilters = document.querySelector('#folder-filters');
const folderError = document.querySelector('#folder-error');
const modeDetails = document.querySelector('#task-mode-details');
const scheduledDate = document.querySelector('#scheduled-date');
const deadlineDate = document.querySelector('#deadline-date');
const repeatFields = document.querySelector('#repeat-fields');
const weekdayOptions = document.querySelector('#weekday-options');
const modeError = document.querySelector('#mode-error');
const repeatFrequency = document.querySelector('#repeat-frequency');
const repeatInterval = document.querySelector('#repeat-interval');
const intervalUnit = document.querySelector('#interval-unit');
const monthlyDay = document.querySelector('#monthly-day');
const yearlyMonth = document.querySelector('#yearly-month');
const yearlyDay = document.querySelector('#yearly-day');
const monthlyFields = document.querySelector('#monthly-fields');
const yearlyFields = document.querySelector('#yearly-fields');
const intervalFields = document.querySelector('#interval-fields');

dateLabel.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());

for (let day = 1; day <= 31; day += 1) {
  monthlyDay.add(new Option(String(day), String(day)));
  yearlyDay.add(new Option(String(day), String(day)));
}
for (let month = 0; month < 12; month += 1) {
  const monthDate = new Date(2026, month, 1);
  const name = new Intl.DateTimeFormat(undefined, { month: 'long' }).format(monthDate);
  yearlyMonth.add(new Option(name, String(month + 1)));
}
monthlyDay.value = String(new Date().getDate());
yearlyMonth.value = String(new Date().getMonth() + 1);
yearlyDay.value = String(new Date().getDate());

function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function shiftDate(value, days) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const defaultFolders = ['Repeating', 'Scheduled', 'Waiting', 'Deadlines'];
const tasks = (Array.isArray(readStored('daymark.tasks', [])) ? readStored('daymark.tasks', []) : [])
  .filter((task) => task && typeof task.title === 'string')
  .map((task) => {
    const legacyFolder = { Rota: 'Repeating', Deadline: 'Deadlines', Scheduled: 'Scheduled', Waiting: 'Waiting' }[task.when];
    const createdAt = task.createdAt || Date.now();
    return {
      ...task,
      id: task.id || makeId(),
      folder: task.folder || legacyFolder || '',
      createdAt,
      createdOn: task.createdOn || todayString(),
    };
  });
const savedFolders = readStored('daymark.folders', []);
const folders = [...defaultFolders, ...(Array.isArray(savedFolders) ? savedFolders : []).filter((folder) =>
  typeof folder === 'string' && !defaultFolders.some((defaultFolder) => defaultFolder.toLocaleLowerCase() === folder.toLocaleLowerCase()))];
let activeView = 'Today';
let activeFolder = '';
let selectedMode = '';
let todayPlan = null;

function saveData() {
  localStorage.setItem('daymark.tasks', JSON.stringify(tasks));
  localStorage.setItem('daymark.folders', JSON.stringify(folders));
}

function savePlan() {
  localStorage.setItem('daymark.todayPlan', JSON.stringify(todayPlan));
}

function renderFolders() {
  folderFilters.replaceChildren();
  const allButton = document.createElement('button');
  allButton.type = 'button';
  allButton.className = `folder-chip${activeFolder === '' ? ' selected' : ''}`;
  allButton.textContent = 'All folders';
  allButton.setAttribute('aria-pressed', String(activeFolder === ''));
  allButton.addEventListener('click', () => { activeFolder = ''; render(); });
  folderFilters.append(allButton);

  folders.forEach((folder) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `folder-chip${activeFolder === folder ? ' selected' : ''}`;
    button.textContent = folder;
    button.setAttribute('aria-pressed', String(activeFolder === folder));
    button.addEventListener('click', () => { activeFolder = folder; render(); });
    folderFilters.append(button);
  });
}

function isRepeatDueToday(task) {
  const rule = task.repeat;
  if (!rule) return false;
  const now = new Date();
  const today = new Intl.DateTimeFormat('en', { weekday: 'short' }).format(now);
  if (rule.frequency === 'daily') return true;
  if (rule.frequency === 'weekly') return Boolean(rule.days?.includes(today));
  if (rule.frequency === 'monthly') return now.getDate() === rule.day;
  if (rule.frequency === 'yearly') return now.getMonth() + 1 === rule.month && now.getDate() === rule.day;
  if (rule.frequency === 'everyDays') {
    const start = new Date(`${task.createdOn}T12:00:00`);
    const current = new Date(`${todayString()}T12:00:00`);
    const elapsedDays = Math.round((current - start) / 86400000);
    return elapsedDays >= 0 && elapsedDays % rule.interval === 0;
  }
  if (rule.frequency === 'everyWeeks' && rule.days?.includes(today)) {
    const start = new Date(`${task.createdOn}T12:00:00`);
    const current = new Date(`${todayString()}T12:00:00`);
    const weekStart = (date) => {
      const monday = new Date(date);
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      return monday;
    };
    const elapsedWeeks = Math.floor((weekStart(current) - weekStart(start)) / 604800000);
    return elapsedWeeks >= 0 && elapsedWeeks % rule.interval === 0;
  }
  return false;
}

function recycleExpiredTasks() {
  const today = todayString();
  let changed = false;
  tasks.forEach((task) => {
    const expiredSchedule = task.folder === 'Scheduled' && task.scheduledDate && task.scheduledDate < today;
    const expiredDeadline = task.folder === 'Deadlines' && task.completeBy && task.completeBy < today;
    if (!task.done && (expiredSchedule || expiredDeadline)) {
      task.returnedFrom = task.folder;
      task.folder = 'Waiting';
      delete task.scheduledDate;
      delete task.completeBy;
      changed = true;
    }
  });
  if (changed) saveData();
}

function candidatePools() {
  const today = todayString();
  const fortnight = shiftDate(today, 14);
  const notDone = (task) => !task.done;
  const byCreated = (a, b) => a.createdAt - b.createdAt;
  const scheduled = tasks.filter((task) => task.folder === 'Scheduled' && notDone(task) && task.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || byCreated(a, b));
  const repeating = tasks.filter((task) => task.folder === 'Repeating' && notDone(task) && task.lastCompletedOn !== today && isRepeatDueToday(task))
    .sort(byCreated);
  const deadlines = tasks.filter((task) => task.folder === 'Deadlines' && notDone(task) && task.completeBy >= today && task.completeBy <= fortnight)
    .sort((a, b) => a.completeBy.localeCompare(b.completeBy) || byCreated(a, b));
  const waiting = tasks.filter((task) => task.folder === 'Waiting' && notDone(task)).sort(byCreated);
  return { scheduled, repeating, deadlines, waiting };
}

function initialTodaySelection() {
  const pools = candidatePools();
  const selected = [];
  const scheduledAndRepeating = [...pools.scheduled, ...pools.repeating];
  if (pools.deadlines.length) {
    selected.push(...scheduledAndRepeating.slice(0, 5), pools.deadlines[0]);
  } else {
    selected.push(...scheduledAndRepeating.slice(0, 6));
  }
  let waitingCount = 0;
  for (const task of pools.waiting) {
    if (selected.length >= 6 || waitingCount >= 2) break;
    selected.push(task);
    waitingCount += 1;
  }
  return selected.map((task) => task.id);
}

function ensureTodayPlan() {
  const storedPlan = readStored('daymark.todayPlan', null);
  if (storedPlan?.date === todayString() && Array.isArray(storedPlan.selectedIds)) {
    todayPlan = {
      date: storedPlan.date,
      selectedIds: storedPlan.selectedIds,
      dismissedIds: Array.isArray(storedPlan.dismissedIds) ? storedPlan.dismissedIds : [],
      deadlineOverride: Boolean(storedPlan.deadlineOverride),
    };
  } else {
    todayPlan = { date: todayString(), selectedIds: initialTodaySelection(), dismissedIds: [] };
    savePlan();
  }
}

function syncUrgentDeadline() {
  if (todayPlan.deadlineOverride || todayPlan.dismissedIds.some((id) => tasks.find((task) => task.id === id)?.folder === 'Deadlines')) return;
  const nearest = candidatePools().deadlines[0];
  if (!nearest) return;

  const currentIndex = todayPlan.selectedIds.findIndex((id) => tasks.find((task) => task.id === id)?.folder === 'Deadlines');
  if (currentIndex >= 0) {
    if (todayPlan.selectedIds[currentIndex] !== nearest.id) {
      todayPlan.selectedIds[currentIndex] = nearest.id;
      savePlan();
    }
    return;
  }

  let insertAt = todayPlan.selectedIds.findIndex((id) => {
    const folder = tasks.find((task) => task.id === id)?.folder;
    return folder === 'Waiting';
  });
  if (insertAt < 0) insertAt = todayPlan.selectedIds.length;
  todayPlan.selectedIds.splice(insertAt, 0, nearest.id);
  if (todayPlan.selectedIds.length > 6) {
    let waitingIndex = -1;
    todayPlan.selectedIds.forEach((id, index) => {
      if (tasks.find((task) => task.id === id)?.folder === 'Waiting') waitingIndex = index;
    });
    todayPlan.selectedIds.splice(waitingIndex >= 0 ? waitingIndex : todayPlan.selectedIds.length - 1, 1);
  }
  savePlan();
}

function readableDate(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
}

function repeatDescription(rule) {
  if (!rule) return '';
  if (rule.frequency === 'daily') return 'Daily';
  if (rule.frequency === 'weekly') return `Weekly: ${rule.days?.join(', ') || 'No days selected'}`;
  if (rule.frequency === 'monthly') return `Monthly, day ${rule.day}`;
  if (rule.frequency === 'yearly') return `Yearly: ${rule.month}/${rule.day}`;
  if (rule.frequency === 'everyDays') return `Every ${rule.interval} days`;
  if (rule.frequency === 'everyWeeks') return `Every ${rule.interval} weeks: ${rule.days?.join(', ') || 'No days selected'}`;
  return '';
}

function taskDetail(task) {
  if (task.folder === 'Scheduled') return readableDate(task.scheduledDate);
  if (task.folder === 'Deadlines') return `By ${readableDate(task.completeBy)}`;
  if (task.folder === 'Repeating') return repeatDescription(task.repeat);
  return task.returnedFrom ? `Returned from ${task.returnedFrom}` : '';
}

function getTaskDoneToday(task) {
  return task.folder === 'Repeating' ? task.lastCompletedOn === todayString() : Boolean(task.done);
}

function setTaskDone(task, done) {
  if (task.folder === 'Repeating') task.lastCompletedOn = done ? todayString() : '';
  else task.done = done;
  saveData();
}

function getReplacementCandidate(task) {
  const excluded = new Set(todayPlan.selectedIds.filter((id) => id !== task.id));
  todayPlan.dismissedIds.forEach((id) => excluded.add(id));
  const today = todayString();
  const fortnight = shiftDate(today, 14);
  const candidates = tasks.filter((candidate) => candidate.id !== task.id && candidate.folder === task.folder &&
    !candidate.done && !excluded.has(candidate.id) &&
    (candidate.folder !== 'Repeating' || candidate.lastCompletedOn !== today) &&
    (candidate.folder !== 'Scheduled' || candidate.scheduledDate === today) &&
    (candidate.folder !== 'Repeating' || isRepeatDueToday(candidate)) &&
    (candidate.folder !== 'Deadlines' || (candidate.completeBy >= today && candidate.completeBy <= fortnight)));

  if (task.folder === 'Scheduled') candidates.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.createdAt - b.createdAt);
  else if (task.folder === 'Deadlines') candidates.sort((a, b) => a.completeBy.localeCompare(b.completeBy) || a.createdAt - b.createdAt);
  else candidates.sort((a, b) => a.createdAt - b.createdAt);
  return candidates[0];
}

function renderTaskRow(task, { suggested = false } = {}) {
  const item = document.createElement('li');
  item.className = `task-row${getTaskDoneToday(task) ? ' done' : ''}${suggested ? ' suggested-task' : ''}`;
  item.dataset.folder = task.folder;
  const check = document.createElement('input');
  check.className = 'task-check';
  check.type = 'checkbox';
  check.checked = getTaskDoneToday(task);
  check.setAttribute('aria-label', `Mark ${task.title} complete`);
  check.addEventListener('change', () => { setTaskDone(task, check.checked); renderTasks(); });
  const title = document.createElement('span');
  title.className = 'task-title';
  title.textContent = task.title;
  item.append(check, title);

  [task.folder, taskDetail(task)].filter(Boolean).forEach((label) => {
    const badge = document.createElement('small');
    badge.className = 'task-kind';
    badge.textContent = label;
    item.append(badge);
  });

  if (suggested && !getTaskDoneToday(task)) {
    const actions = document.createElement('div');
    actions.className = 'task-actions';
    const replace = document.createElement('button');
    replace.type = 'button';
    replace.className = 'task-action';
    replace.textContent = 'Replace';
    replace.disabled = !getReplacementCandidate(task);
    replace.title = replace.disabled ? 'No other task in this folder is available to swap in.' : 'Choose another task from this folder.';
    replace.setAttribute('aria-label', `Replace ${task.title} with another ${task.folder} task`);
    replace.addEventListener('click', () => replaceSuggestedTask(task));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'task-action remove-task-action';
    remove.textContent = 'Remove today';
    remove.setAttribute('aria-label', `Remove ${task.title} from today's suggestions`);
    remove.addEventListener('click', () => removeSuggestedTask(task));
    actions.append(replace, remove);
    item.append(actions);
  }
  return item;
}

function renderToday() {
  ensureTodayPlan();
  syncUrgentDeadline();
  const visibleTasks = todayPlan.selectedIds.map((id) => tasks.find((task) => task.id === id)).filter(Boolean)
    .filter((task) => !activeFolder || task.folder === activeFolder);
  taskList.replaceChildren(...visibleTasks.map((task) => renderTaskRow(task, { suggested: true })));
  emptyState.hidden = visibleTasks.length > 0;
  focusCount.textContent = `${visibleTasks.length} ${visibleTasks.length === 1 ? 'suggestion' : 'suggestions'}`;
}

function renderOtherView() {
  const folderForView = { Rota: 'Repeating', Deadline: 'Deadlines' }[activeView] || activeView;
  const visibleTasks = tasks.filter((task) => task.folder === folderForView && (!activeFolder || task.folder === activeFolder));
  taskList.replaceChildren(...visibleTasks.map((task) => renderTaskRow(task)));
  emptyState.hidden = visibleTasks.length > 0;
  focusCount.textContent = `${visibleTasks.length} ${visibleTasks.length === 1 ? 'task' : 'tasks'}`;
}

function renderTasks() {
  recycleExpiredTasks();
  if (activeView === 'Today') renderToday();
  else renderOtherView();
}

function render() {
  renderFolders();
  renderTasks();
}

function dismissForToday(task) {
  if (!todayPlan.dismissedIds.includes(task.id)) todayPlan.dismissedIds.push(task.id);
}

function removeSuggestedTask(task) {
  todayPlan.selectedIds = todayPlan.selectedIds.filter((id) => id !== task.id);
  dismissForToday(task);
  savePlan();
  renderTasks();
}

function replaceSuggestedTask(task) {
  const replacement = getReplacementCandidate(task);
  if (!replacement) return;
  const index = todayPlan.selectedIds.indexOf(task.id);
  if (index < 0) return;
  dismissForToday(task);
  todayPlan.selectedIds[index] = replacement.id;
  if (task.folder === 'Deadlines') todayPlan.deadlineOverride = true;
  savePlan();
  renderTasks();
}

function resetTaskForm() {
  taskForm.reset();
  selectedMode = '';
  modeDetails.hidden = true;
  document.querySelectorAll('[data-task-mode]').forEach((button) => {
    button.classList.remove('selected');
    button.setAttribute('aria-pressed', 'false');
  });
  document.querySelector('#scheduled-fields').hidden = true;
  document.querySelector('#deadline-fields').hidden = true;
  repeatFields.hidden = true;
  weekdayOptions.hidden = true;
  monthlyFields.hidden = true;
  yearlyFields.hidden = true;
  intervalFields.hidden = true;
  repeatFrequency.value = 'daily';
  [...taskForm.querySelectorAll('input[name="repeatDay"]')].forEach((input) => { input.checked = false; });
  repeatInterval.value = '2';
  intervalUnit.textContent = 'days';
  repeatInterval.max = '365';
  modeError.hidden = true;
  scheduledDate.required = false;
  deadlineDate.required = false;
  scheduledDate.min = todayString();
  deadlineDate.min = todayString();
}

function createTask(folder, details = {}) {
  recycleExpiredTasks();
  ensureTodayPlan();
  const task = { id: makeId(), title: titleInput.value.trim(), folder, done: false, createdAt: Date.now(), createdOn: todayString(), ...details };
  tasks.push(task);
  saveData();
  if (!activeFolder) addTodaySuggestion(task);
  taskDialog.close();
  resetTaskForm();
  renderTasks();
}

function taskCanBeSuggestedToday(task) {
  if (task.folder === 'Scheduled') return task.scheduledDate === todayString();
  if (task.folder === 'Repeating') return isRepeatDueToday(task);
  if (task.folder === 'Deadlines') {
    if (todayPlan.deadlineOverride || todayPlan.dismissedIds.some((id) => tasks.find((item) => item.id === id)?.folder === 'Deadlines')) return false;
    if (task.completeBy < todayString() || task.completeBy > shiftDate(todayString(), 14)) return false;
    const currentDeadline = todayPlan.selectedIds.map((id) => tasks.find((item) => item.id === id))
      .find((item) => item?.folder === 'Deadlines');
    return !currentDeadline || task.completeBy < currentDeadline.completeBy;
  }
  if (task.folder === 'Waiting') return todayPlan.selectedIds.filter((id) => tasks.find((item) => item.id === id)?.folder === 'Waiting').length < 2;
  return false;
}

function addTodaySuggestion(task) {
  if (!taskCanBeSuggestedToday(task) || todayPlan.selectedIds.includes(task.id)) return;
  if (task.folder === 'Deadlines') {
    const deadlineIndex = todayPlan.selectedIds.findIndex((id) => tasks.find((item) => item.id === id)?.folder === 'Deadlines');
    if (deadlineIndex >= 0) {
      todayPlan.selectedIds[deadlineIndex] = task.id;
      savePlan();
      return;
    }
  }
  const rank = { Scheduled: 0, Repeating: 1, Deadlines: 2, Waiting: 3 };
  let insertAt = todayPlan.selectedIds.findIndex((id) => rank[tasks.find((item) => item.id === id)?.folder] > rank[task.folder]);
  if (insertAt < 0) insertAt = todayPlan.selectedIds.length;
  todayPlan.selectedIds.splice(insertAt, 0, task.id);
  if (todayPlan.selectedIds.length > 6) {
    let waitingIndex = -1;
    todayPlan.selectedIds.forEach((id, index) => {
      if (tasks.find((item) => item.id === id)?.folder === 'Waiting') waitingIndex = index;
    });
    if (task.folder !== 'Waiting' && waitingIndex >= 0) todayPlan.selectedIds.splice(waitingIndex, 1);
    else todayPlan.selectedIds.pop();
  }
  savePlan();
}

document.querySelectorAll('[data-open-add]').forEach((button) => button.addEventListener('click', () => {
  resetTaskForm();
  taskDialog.showModal();
  titleInput.focus();
}));
document.querySelector('[data-close-add]').addEventListener('click', () => taskDialog.close());
taskDialog.addEventListener('click', (event) => { if (event.target === taskDialog) taskDialog.close(); });
taskDialog.addEventListener('close', resetTaskForm);

document.querySelectorAll('[data-task-mode]').forEach((button) => button.addEventListener('click', () => {
  const mode = button.dataset.taskMode;
  modeError.hidden = true;
  if (mode === 'waiting') {
    if (!titleInput.reportValidity()) return;
    createTask('Waiting');
    return;
  }

  selectedMode = mode;
  document.querySelectorAll('[data-task-mode]').forEach((choice) => {
    const selected = choice === button;
    choice.classList.toggle('selected', selected);
    choice.setAttribute('aria-pressed', String(selected));
  });
  modeDetails.hidden = false;
  document.querySelector('#scheduled-fields').hidden = mode !== 'scheduled';
  document.querySelector('#deadline-fields').hidden = mode !== 'deadline';
  repeatFields.hidden = mode !== 'repeating';
  scheduledDate.required = mode === 'scheduled';
  deadlineDate.required = mode === 'deadline';
  if (mode === 'scheduled') {
    scheduledDate.min = todayString();
    scheduledDate.showPicker?.();
  } else if (mode === 'deadline') {
    deadlineDate.min = todayString();
    deadlineDate.showPicker?.();
  }
}));

repeatFrequency.addEventListener('change', () => {
  const frequency = repeatFrequency.value;
  weekdayOptions.hidden = frequency !== 'weekly' && frequency !== 'everyWeeks';
  monthlyFields.hidden = frequency !== 'monthly';
  yearlyFields.hidden = frequency !== 'yearly';
  intervalFields.hidden = frequency !== 'everyDays' && frequency !== 'everyWeeks';
  const usesWeeks = frequency === 'everyWeeks';
  intervalUnit.textContent = usesWeeks ? 'weeks' : 'days';
  repeatInterval.max = usesWeeks ? '52' : '365';
});

taskForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!titleInput.reportValidity()) return;
  if (selectedMode === 'scheduled') {
    if (!scheduledDate.reportValidity()) return;
    createTask('Scheduled', { scheduledDate: scheduledDate.value });
  } else if (selectedMode === 'deadline') {
    if (!deadlineDate.reportValidity()) return;
    createTask('Deadlines', { completeBy: deadlineDate.value });
  } else if (selectedMode === 'repeating') {
    const frequency = repeatFrequency.value;
    const days = [...taskForm.querySelectorAll('input[name="repeatDay"]:checked')].map((input) => input.value);
    if ((frequency === 'weekly' || frequency === 'everyWeeks') && days.length === 0) {
      modeError.textContent = 'Choose at least one day for this repeat.';
      modeError.hidden = false;
      return;
    }
    if (frequency === 'everyDays' || frequency === 'everyWeeks') {
      if (!repeatInterval.reportValidity()) return;
      createTask('Repeating', { repeat: { frequency, interval: Number(repeatInterval.value), days } });
      return;
    }
    const repeat = frequency === 'monthly' ? { frequency, day: Number(monthlyDay.value) }
      : frequency === 'yearly' ? { frequency, month: Number(yearlyMonth.value), day: Number(yearlyDay.value) }
        : { frequency, days };
    createTask('Repeating', { repeat });
  }
});

document.querySelector('[data-open-folder]').addEventListener('click', () => {
  folderError.hidden = true;
  folderForm.reset();
  folderDialog.showModal();
  folderNameInput.focus();
});
document.querySelector('[data-close-folder]').addEventListener('click', () => folderDialog.close());
folderDialog.addEventListener('click', (event) => { if (event.target === folderDialog) folderDialog.close(); });
folderForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = folderNameInput.value.trim();
  if (folders.some((folder) => folder.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    folderError.textContent = 'A folder with this name already exists.';
    folderError.hidden = false;
    folderNameInput.focus();
    return;
  }
  folders.push(name);
  activeFolder = name;
  saveData();
  folderDialog.close();
  render();
});

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => {
  activeView = button.dataset.view;
  document.querySelectorAll('.nav-item').forEach((item) => {
    const isCurrent = item === button;
    item.classList.toggle('active', isCurrent);
    if (isCurrent) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  pageTitle.textContent = activeView;
  document.title = `${activeView} — MyDay`;
  renderTasks();
}));

recycleExpiredTasks();
ensureTodayPlan();
render();
