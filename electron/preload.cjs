"use strict";
const { contextBridge, ipcRenderer } = require("electron");

const INVOKE = /^(sys|audio|shell|apps|games|launch|win|media|fs|key|gemini|desktop|dialog|log|update|bar):/;
const EVENTS = new Set(["win:changed", "fs:changed", "monitors:changed", "status:changed", "bar:reveal", "switcher:open", "switcher:next", "switcher:commit", "game:active", "nav"]);

contextBridge.exposeInMainWorld("mogNative", {
  version: ipcRenderer.sendSync("sys:version"),
  platform: process.platform,
  invoke: (channel, ...args) => {
    if (channel !== "launch" && !INVOKE.test(channel)) return Promise.reject(new Error("İzinsiz kanal: " + channel));
    return ipcRenderer.invoke(channel, ...args);
  },
  on: (channel, cb) => {
    if (!EVENTS.has(channel)) return () => {};
    const h = (_e, p) => cb(p);
    ipcRenderer.on(channel, h);
    return () => ipcRenderer.removeListener(channel, h);
  },
});
