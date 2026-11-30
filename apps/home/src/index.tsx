import { mount } from "@geastack/core";
import "../../../shared";
import { App } from "./app";
import { boot } from "./home";

boot();
mount(App);
