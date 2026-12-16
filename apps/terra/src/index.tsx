import { Display, mount } from "@geastack/core";
import "../../../shared";
import { App } from "./app";
import { flight } from "./stores/flight";

Display.setAA(4);
flight.start();
mount(App);
