import { mount } from "@geastack/core";
import "../../../shared";
import { App } from "./app";
import { boot, mounted } from "./showcase";

boot();
mount(App);
mounted();
