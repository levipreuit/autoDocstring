import chai = require("chai");
import "mocha";

import { getDefaultIndentation, preprocessLines, stripMultiLineStrings } from "../../parse/utilities";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("stripMultiLineStrings()", () => {
    it("should pass through lines with no triple quotes", () => {
        const lines = ["def foo(x):", "    return x"];
        expect(stripMultiLineStrings(lines)).to.deep.equal(lines);
    });

    it("should blank out lines inside a triple-double-quote string", () => {
        const lines = ['    x = """', "    content", '    """'];
        expect(stripMultiLineStrings(lines)).to.deep.equal(['    x = ', "", ""]);
    });

    it("should blank out lines inside a triple-single-quote string", () => {
        const lines = ["    x = '''", "    content", "    '''"];
        expect(stripMultiLineStrings(lines)).to.deep.equal(["    x = ", "", ""]);
    });

    it("should strip inline triple-quoted strings", () => {
        expect(stripMultiLineStrings(['    x = """hello"""'])).to.deep.equal(['    x = ']);
    });

    it("should keep content after a closing triple quote on the same line", () => {
        const lines = ['    x = """', "    content", '    """ + y'];
        expect(stripMultiLineStrings(lines)).to.deep.equal(['    x = ', "", ' + y']);
    });
});

describe("getDefaultIndentation()", () => {
    it("should return 4 space indentation correctly", () => {
        const result = getDefaultIndentation(true, 4);

        expect(result).to.equal("    ");
    });

    it("should return 2 space indentation correctly", () => {
        const result = getDefaultIndentation(true, 2);

        expect(result).to.equal("  ");
    });

    it("should return tab indentation correctly", () => {
        let result = getDefaultIndentation(false, 4);

        expect(result).to.equal("\t");

        result = getDefaultIndentation(false, 8);

        expect(result).to.equal("\t");
    });
});

describe("preprocessLines()", () => {
    it('should trim lines passed.', () => {
        const result = preprocessLines([
            '    foo    ',
            '\t\tbar\t\t',
            '\r\rbatz\r\r',
            '\t\rhello\t\r',
            '\t\t    \r\t  world\t\r  \r\t  '
        ]);
        expect(result).to.be.deep.equal([
            'foo',
            'bar',
            'batz',
            'hello',
            'world'
        ]);
    });

    it('should discard comments.', () => {
        const result = preprocessLines([
            'foo',
            '# hello world'
        ]);
        expect(result).to.be.deep.equal([
            'foo'
        ]);
    });

    it("should strip trailing backslash line continuation characters (issue #182)", () => {
        const result = preprocessLines(["def foo(x,\\", "        y):"]);
        expect(result).to.deep.equal(["def foo(x,", "y):"]);
    });
});
