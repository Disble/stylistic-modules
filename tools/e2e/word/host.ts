// @ts-nocheck -- lab helper page outside the plugin workspace.
/* global Word, window */

async function ooxml() {
  return Word.run(async (context) => {
    const ooxml = context.document.body.getOoxml();
    await context.sync();
    return ooxml.value;
  });
}

async function save() {
  await Word.run(async (context) => {
    context.document.save();
    await context.sync();
    context.document.load("saved");
    await context.sync();
    if (!context.document.saved) {
      throw new Error("Word did not save the synthetic document");
    }
  });
}

window.WordHost = { ooxml, save };
