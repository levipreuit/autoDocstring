import chai = require("chai");
import "mocha";

import { TemplateData } from "../../docstring/template_data";
import { DocstringParts } from "../../docstring_parts";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

function baseParts(): DocstringParts {
    return {
        name: "foo",
        decorators: [],
        args: [],
        kwargs: [],
        positionalOnlyArgs: [],
        keywordOnlyArgs: [],
        exceptions: [],
        returns: undefined,
        yields: undefined,
    };
}

describe("TemplateData", () => {
    describe("includePosOnlyKwOnlyLabels", () => {
        it("when false, keeps all args in args and leaves pos/kw-only lists empty", () => {
            const parts = { ...baseParts(), args: [{ var: "x", type: "int" }] };
            const data = new TemplateData(parts, true, false, false);
            expect(data.args.map((a) => a.var)).to.eql(["x"]);
            expect(data.positionalOnlyArgs).to.eql([]);
            expect(data.keywordOnlyArgs).to.eql([]);
        });

        it("when true, splits args into positional-only, keyword-only, and regular", () => {
            const parts = {
                ...baseParts(),
                args: [
                    { var: "x", type: "int" },
                    { var: "y", type: "str" },
                    { var: "z", type: "bool" },
                ],
                positionalOnlyArgs: [{ var: "x", type: "int" }],
                keywordOnlyArgs: [{ var: "z", type: "bool" }],
            };
            const data = new TemplateData(parts, true, false, false, true, true);
            expect(data.args.map((a) => a.var)).to.eql(["y"]);
            expect(data.positionalOnlyArgs.map((a) => a.var)).to.eql(["x"]);
            expect(data.keywordOnlyArgs.map((a) => a.var)).to.eql(["z"]);
        });

        it("when true, assigns _type_ to positionalOnlyArgs with no type", () => {
            const parts = {
                ...baseParts(),
                args: [{ var: "x", type: undefined }],
                positionalOnlyArgs: [{ var: "x", type: undefined }],
            };
            const data = new TemplateData(parts, true, false, false, true, true);
            expect(data.positionalOnlyArgs[0].type).to.equal("_type_");
        });

        it("when true, assigns _type_ to keywordOnlyArgs with no type", () => {
            const parts = {
                ...baseParts(),
                args: [{ var: "x", type: undefined }],
                keywordOnlyArgs: [{ var: "x", type: undefined }],
            };
            const data = new TemplateData(parts, true, false, false, true, true);
            expect(data.keywordOnlyArgs[0].type).to.equal("_type_");
        });
    });

    describe("removeTypes() with varArgs and doubleStarKwargs", () => {
        it("should clear varArgs type when guessTypes is false", () => {
            const parts = { ...baseParts(), varArgs: { var: "args", type: "int" } };
            const data = new TemplateData(parts, false, false, false);
            // removeTypes clears it; addDefaultTypePlaceholders then sets "_type_"
            expect(data.varArgs?.type).to.equal("_type_");
        });

        it("should clear doubleStarKwargs type when guessTypes is false", () => {
            const parts = { ...baseParts(), doubleStarKwargs: { var: "kwargs", type: "str" } };
            const data = new TemplateData(parts, false, false, false);
            expect(data.doubleStarKwargs?.type).to.equal("_type_");
        });
    });

    describe("addDefaultTypePlaceholders()", () => {
        it("should assign _type_ to varArgs with no type", () => {
            const parts = { ...baseParts(), varArgs: { var: "args", type: undefined } };
            const data = new TemplateData(parts, true, false, false);
            expect(data.varArgs?.type).to.equal("_type_");
        });

        it("should not overwrite a defined varArgs type", () => {
            const parts = { ...baseParts(), varArgs: { var: "args", type: "int" } };
            const data = new TemplateData(parts, true, false, false);
            expect(data.varArgs?.type).to.equal("int");
        });

        it("should assign _type_ to doubleStarKwargs with no type", () => {
            const parts = {
                ...baseParts(),
                doubleStarKwargs: { var: "kwargs", type: undefined },
            };
            const data = new TemplateData(parts, true, false, false);
            expect(data.doubleStarKwargs?.type).to.equal("_type_");
        });

        it("should not overwrite a defined doubleStarKwargs type", () => {
            const parts = { ...baseParts(), doubleStarKwargs: { var: "kwargs", type: "str" } };
            const data = new TemplateData(parts, true, false, false);
            expect(data.doubleStarKwargs?.type).to.equal("str");
        });

        it("should assign _type_ to class attributes with no type", () => {
            const parts = {
                ...baseParts(),
                classAttributes: [{ var: "count", type: undefined }],
            };
            const data = new TemplateData(parts, true, false, false);
            expect(data.attributes[0].type).to.equal("_type_");
        });

        it("should not overwrite a defined class attribute type", () => {
            const parts = {
                ...baseParts(),
                classAttributes: [{ var: "count", type: "int" }],
            };
            const data = new TemplateData(parts, true, false, false);
            expect(data.attributes[0].type).to.equal("int");
        });
    });
});
