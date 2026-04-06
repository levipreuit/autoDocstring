import chai = require("chai");
import "mocha";

import { parse } from "../../parse/parse";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("parse()", () => {
    it("should route a function definition to the function pipeline", () => {
        const document = "def foo(x: int, y: str = 'default'):\n    \"\"\"";
        const result = parse(document, 1);
        expect(result.args).to.have.lengthOf(1);
        expect(result.args[0].var).to.equal("x");
        expect(result.kwargs).to.have.lengthOf(1);
        expect(result.kwargs[0].var).to.equal("y");
    });

    it("should route a class definition to the class pipeline", () => {
        const document = "class Foo:\n    \"\"\"\n    def __init__(self, x: int):\n        pass";
        const result = parse(document, 1);
        expect(result.contextType).to.equal("class");
        expect(result.args).to.have.lengthOf(1);
        expect(result.args[0].var).to.equal("x");
    });

    it("should return module context when document has no def or class", () => {
        const document = "# top-of-file comment\n\"\"\"";
        const result = parse(document, 1);
        expect(result.contextType).to.equal("module");
    });

    it("should return module context when cursor is before the first def or class", () => {
        const document = "\"\"\"\ndef foo(): pass";
        const result = parse(document, 0);
        expect(result.contextType).to.equal("module");
    });
});
