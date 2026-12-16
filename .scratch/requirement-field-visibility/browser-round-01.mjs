const NAME='requirement-field-visibility-20261216';
const existing=(await listTaskSpaces()).find(task=>task.name===NAME);
const task=existing?await useTaskSpace(NAME):await createTaskSpace(NAME);
const page=task.page('p1');
console.log(await task.tabs());
