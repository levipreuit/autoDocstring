import chai = require("chai");
import "mocha";

import { parseModule } from "../../parse/parse_module";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("parseModule()", () => {
    it("should return module contextType", () => {
        const result = parseModule("def foo(): pass");
        expect(result.contextType).to.equal("module");
    });

    it("should list top-level functions", () => {
        const doc = [
            "def foo():",
            "    pass",
            "",
            "def bar(x: int):",
            "    pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleFunctions.map((f) => f.name)).to.eql(["foo", "bar"]);
    });

    it("should list top-level classes", () => {
        const doc = [
            "class Foo:",
            "    pass",
            "class Bar:",
            "    pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleClasses.map((c) => c.name)).to.eql(["Foo", "Bar"]);
    });

    it("should not include nested (indented) functions", () => {
        const doc = [
            "def outer():",
            "    def inner():",
            "        pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleFunctions.map((f) => f.name)).to.eql(["outer"]);
    });

    it("should not include methods inside classes", () => {
        const doc = [
            "class Foo:",
            "    def method(self):",
            "        pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleFunctions).to.eql([]);
        expect(result.moduleClasses.map((c) => c.name)).to.eql(["Foo"]);
    });

    it("should handle async def at top level", () => {
        const doc = "async def fetch(): pass";
        const result = parseModule(doc);
        expect(result.moduleFunctions.map((f) => f.name)).to.eql(["fetch"]);
    });

    it("should not match def inside a string", () => {
        const doc = [
            '"""',
            "def fake_func(): pass",
            '"""',
            "def real_func(): pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleFunctions.map((f) => f.name)).to.eql(["real_func"]);
    });

    it("should return empty arrays and no exceptions for an empty file", () => {
        const result = parseModule("");
        expect(result.moduleFunctions).to.eql([]);
        expect(result.moduleClasses).to.eql([]);
        expect(result.exceptions).to.eql([]);
        expect(result.returns).to.equal(undefined);
    });

    it("should not match commented-out def lines", () => {
        const doc = [
            "# def commented(): pass",
            "def real(): pass",
        ].join("\n");
        const result = parseModule(doc);
        expect(result.moduleFunctions.map((f) => f.name)).to.eql(["real"]);
    });
});
