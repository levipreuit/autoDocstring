import chai = require("chai");
import "mocha";

import { parseParameters } from "../../parse";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("parseParameters()", () => {
    it("should parse an array of strings into a docstring struct", () => {
        const parameterTokens = [
            "@decorator1",
            "@decorator2",
            "param1",
            "param2: int",
            "param3 = 1",
            "param4: str = 'abc'",
            "-> int",
        ];

        const body = ["   raise Exception", "raise Exception2"];

        const functionName = "function";

        const result = parseParameters(parameterTokens, body, functionName);

        expect(result).to.eql({
            name: "function",
            decorators: [{ name: "decorator1" }, { name: "decorator2" }],
            args: [
                { var: "param1", type: undefined },
                { var: "param2", type: "int" },
            ],
            kwargs: [
                { var: "param3", default: "1", type: "int", optional: true },
                { var: "param4", default: "'abc'", type: "str", optional: false },
            ],
            varArgs: undefined,
            doubleStarKwargs: undefined,
            positionalOnlyArgs: [],
            keywordOnlyArgs: [],
            returns: { type: "int" },
            yields: undefined,
            exceptions: [{ type: "Exception" }, { type: "Exception2" }],
        });
    });

    it("should parse args with and without type hints", () => {
        const parameterTokens = ["param1: List[string]", "param2"];
        const result = parseParameters(parameterTokens, [], "name");

        expect(result.args).to.have.deep.members([
            { var: "param1", type: "List[string]" },
            { var: "param2", type: undefined },
        ]);
    });

    it("should parse args, kwargs, and return with Literal type hints", () => {
        const parameterTokens = [
            `param1: Literal["foo"]`,
            `param2: Literal['bar'] = "bar"`,
            `-> Literal["baz"]`,
        ];
        const result = parseParameters(parameterTokens, [], "name");

        expect(result).to.eql({
            name: "name",
            args: [{ var: "param1", type: `Literal["foo"]` }],
            kwargs: [{ var: "param2", default: `"bar"`, type: `Literal['bar']`, optional: false }],
            varArgs: undefined,
            doubleStarKwargs: undefined,
            positionalOnlyArgs: [],
            keywordOnlyArgs: [],
            returns: { type: `Literal["baz"]` },
            decorators: [],
            exceptions: [],
            yields: undefined,
        });
    });

    it("should parse kwargs with and without type hints", () => {
        const parameterTokens = ["param1: List[int] = [1,2]", "param2 = 'abc'"];
        const result = parseParameters(parameterTokens, [], "name");

        expect(result.kwargs).to.have.deep.members([
            { var: "param1", default: "[1,2]", type: "List[int]", optional: false },
            { var: "param2", default: "'abc'", type: "str", optional: true },
        ]);
    });

    describe("optional field on kwargs (issue #228)", () => {
        it("should set optional=true for kwargs without a type hint", () => {
            const result = parseParameters(["x = 5"], [], "name");
            expect(result.kwargs[0].optional).to.equal(true);
        });

        it("should set optional=false for kwargs with a type hint", () => {
            const result = parseParameters(["x: int = 5"], [], "name");
            expect(result.kwargs[0].optional).to.equal(false);
        });
    });

    describe("Unicode parameter names (PEP 3131)", () => {
        it("should parse Unicode argument names", () => {
            const result = parseParameters(["résumé: str", "λ: int"], [], "name");
            expect(result.args).to.have.deep.members([
                { var: "résumé", type: "str" },
                { var: "λ", type: "int" },
            ]);
        });

        it("should parse Unicode kwarg names", () => {
            const result = parseParameters(["_ñame: str = 'abc'"], [], "name");
            expect(result.kwargs).to.have.deep.members([
                { var: "_ñame", default: "'abc'", type: "str", optional: false },
            ]);
        });
    });

    describe("parseReturns", () => {
        it("should parse return types", () => {
            const parameterTokens = ["-> List[int]"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal({
                type: "List[int]",
            });
        });

        it("should parse PEP 604 type hint return types", () => {
            const parameterTokens = ["-> int | float"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal({
                type: "int | float",
            });
        });

        it("should parse return types wrapped in single quotes", () => {
            expect(parseParameters(["-> 'List[Type]'"], [], "name").returns).to.deep.equal({
                type: "List[Type]",
            });
        });

        it("should parse return types wrapped in double quotes", () => {
            expect(parseParameters(['-> "List[Type]"'], [], "name").returns).to.deep.equal({
                type: "List[Type]",
            });
        });

        it("should parse tuple return types", () => {
            const result = parseParameters(["-> (int, str)"], [], "name");
            expect(result.returns).to.deep.equal({ type: "(int, str)" });
        });

        it("should parse starred return types", () => {
            const result = parseParameters(["-> tuple[*Ts]"], [], "name");
            expect(result.returns).to.deep.equal({ type: "tuple[*Ts]" });
        });

        it("should not parse '-> NoReturn' return types", () => {
            const result = parseParameters(["-> NoReturn"], [], "name");
            expect(result.returns).to.deep.equal(undefined);
        });

        it("should not parse '-> Never' return types", () => {
            const result = parseParameters(["-> Never"], [], "name");
            expect(result.returns).to.deep.equal(undefined);
        });

        it("should not parse '-> None' return types", () => {
            const parameterTokens = ["-> None"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal(undefined);
        });

        it("should not parse '-> Generator' return types", () => {
            const parameterTokens = ["-> Generator[int]"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal(undefined);
        });

        it("should not parse '-> Iterator' return types", () => {
            const parameterTokens = ["-> Iterator[int]"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal(undefined);
        });
    });

    describe("parseYields (async generators)", () => {
        it("should produce yields for AsyncGenerator return type", () => {
            const result = parseParameters(["-> AsyncGenerator[int, None]"], [], "name");
            expect(result.yields).to.deep.equal({ type: "AsyncGenerator[int, None]" });
            expect(result.returns).to.equal(undefined);
        });

        it("should produce yields for AsyncIterator return type", () => {
            const result = parseParameters(["-> AsyncIterator[str]"], [], "name");
            expect(result.yields).to.deep.equal({ type: "AsyncIterator[str]" });
            expect(result.returns).to.equal(undefined);
        });
    });

    describe("parseYields", () => {
        it("should use the signature return type if it is an Iterator", () => {
            const parameterTokens = ["-> Iterator[int]"];
            const body: string[] = [];
            const result = parseParameters(parameterTokens, body, "name");

            expect(result.yields).to.deep.equal({
                type: "Iterator[int]",
            });
        });

        it("should use the signature return type if it is an Generator", () => {
            const parameterTokens = ["-> Generator[int]"];
            const body: string[] = [];
            const result = parseParameters(parameterTokens, body, "name");

            expect(result.yields).to.deep.equal({
                type: "Generator[int]",
            });
        });

        it("Should use the return type as the yield type if a yield exists in the body", () => {
            const parameterTokens = ["-> int"];
            const body = ["yield 4"];
            const result = parseParameters(parameterTokens, body, "name");

            expect(result.yields).to.eql({
                type: "Iterator[int]",
            });
        });

        it("Should return a yield without type if a yield exists in the body but there is no return signature", () => {
            const parameterTokens = [""];
            const body = ["yield 4"];
            const result = parseParameters(parameterTokens, body, "name");

            expect(result.yields).to.eql({
                type: undefined,
            });
        });

        it("Should return undefined if no yield exists in the signature or body", () => {
            const parameterTokens = ["-> List[int]"];
            const body: string[] = [];
            const result = parseParameters(parameterTokens, body, "name");

            expect(result.yields).to.eql(undefined);
        });
    });

    it("should result in no yield if there is no yield type or yield in body", () => {
        const result = parseParameters([], [], "name");

        expect(result.returns).to.eql(undefined);
    });

    it("should parse the return from the body if there is no return type in the definition", () => {
        const parameterTokens = ["param1"];
        const body = ["return 3"];
        const result = parseParameters(parameterTokens, body, "");

        expect(result.returns).to.eql({
            type: undefined,
        });
    });

    it("should result in no return if there is no return type or return in body", () => {
        const result = parseParameters([], [], "name");

        expect(result.returns).to.eql(undefined);
    });

    it("should parse simple exception", () => {
        const functionContent = ["raise Exception"];
        const result = parseParameters([], functionContent, "");

        expect(result.exceptions).to.have.deep.members([{ type: "Exception" }]);
    });

    it("should find all exceptions in a function body", () => {
        const functionContent = [
            "let = func()",
            "if let == 'bad':",
            "    raise BadVar",
            "try:",
            "    somethingRisky()",
            "catch Error:",
            "    raise RiskyException",
            "raise AlwaysCrapsOut",
        ];
        const result = parseParameters([], functionContent, "");

        expect(result.exceptions).to.have.deep.members([
            { type: "BadVar" },
            { type: "RiskyException" },
            { type: "AlwaysCrapsOut" },
        ]);
    });

    it("should not parse exception after inline comment", () => {
        const functionContent = ["arg1 + arg2 # todo: raise an error"];
        const result = parseParameters([], functionContent, "");

        expect(result.exceptions).to.eql([]);
    });

    it("should deduplicate exceptions raised multiple times (issue #250)", () => {
        const body = ["raise ValueError", "raise ValueError", "raise TypeError"];
        const result = parseParameters([], body, "");
        expect(result.exceptions).to.have.deep.members([
            { type: "ValueError" },
            { type: "TypeError" },
        ]);
    });

    describe("parsePositionalOnlyArgs and parseKeywordOnlyArgs (PEP 570)", () => {
        it("should parse positional-only args (before /)", () => {
            const result = parseParameters(["a: int", "b", "/", "c"], [], "name");
            expect(result.positionalOnlyArgs).to.have.deep.members([
                { var: "a", type: "int" },
                { var: "b", type: undefined },
            ]);
        });

        it("should parse keyword-only args (after bare *)", () => {
            const result = parseParameters(["a", "*", "b: str", "c = 1"], [], "name");
            expect(result.keywordOnlyArgs).to.have.deep.members([
                { var: "b", type: "str" },
            ]);
        });

        it("should return empty arrays when no / or bare * present", () => {
            const result = parseParameters(["a", "b = 1"], [], "name");
            expect(result.positionalOnlyArgs).to.deep.equal([]);
            expect(result.keywordOnlyArgs).to.deep.equal([]);
        });

        it("should not mistake *args for the bare * separator", () => {
            const result = parseParameters(["a", "*args", "b = 1"], [], "name");
            expect(result.keywordOnlyArgs).to.deep.equal([]);
        });

        it("should include all args in args regardless of / or * boundary", () => {
            const result = parseParameters(["a", "b", "/", "c", "*", "d"], [], "name");
            expect(result.args).to.have.deep.members([
                { var: "a", type: undefined },
                { var: "b", type: undefined },
                { var: "c", type: undefined },
                { var: "d", type: undefined },
            ]);
        });
    });

    describe("parseVarArgs and parseDoubleStarKwargs", () => {
        it("should parse *args with type annotation", () => {
            const result = parseParameters(["*args: int"], [], "name");
            expect(result.varArgs).to.deep.equal({ var: "args", type: "int" });
        });

        it("should parse *args without type annotation", () => {
            const result = parseParameters(["*args"], [], "name");
            expect(result.varArgs).to.deep.equal({ var: "args", type: undefined });
        });

        it("should parse **kwargs with type annotation", () => {
            const result = parseParameters(["**kwargs: str"], [], "name");
            expect(result.doubleStarKwargs).to.deep.equal({ var: "kwargs", type: "str" });
        });

        it("should parse **kwargs without type annotation", () => {
            const result = parseParameters(["**kwargs"], [], "name");
            expect(result.doubleStarKwargs).to.deep.equal({ var: "kwargs", type: undefined });
        });

        it("should not parse bare * separator as varArgs", () => {
            const result = parseParameters(["param1", "*", "param2 = 1"], [], "name");
            expect(result.varArgs).to.equal(undefined);
        });

        it("should not include *args in the args array", () => {
            const result = parseParameters(["*args: int", "param1"], [], "name");
            expect(result.args).to.have.deep.members([{ var: "param1", type: undefined }]);
        });

        it("should not include **kwargs (no default) in the kwargs array", () => {
            const result = parseParameters(["**kwargs: str"], [], "name");
            expect(result.kwargs).to.deep.equal([]);
        });
    });

    context("when the parameters have strange spacing", () => {
        it("should parse args with strange spacing", () => {
            const parameterTokens = [" param1 :    int ", "  param2 ", "param3:List[int]"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.args).to.have.deep.members([
                { var: "param1", type: "int" },
                { var: "param2", type: undefined },
                { var: "param3", type: "List[int]" },
            ]);
        });

        it("should parse kwargs with strange spacing", () => {
            const parameterTokens = [" param1 : str\t=\t'abc'", " param2    =  1", "param3:int=2"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.kwargs).to.have.deep.members([
                { var: "param1", default: "'abc'", type: "str", optional: false },
                { var: "param2", default: "1", type: "int", optional: true },
                { var: "param3", default: "2", type: "int", optional: false },
            ]);
        });

        it("should parse return types with strange spacing", () => {
            const parameterTokens = ["\t -> \tint  \t"];
            const result = parseParameters(parameterTokens, [], "name");

            expect(result.returns).to.deep.equal({
                type: "int",
            });
        });
    });

    describe("body scan word boundaries (PR #296)", () => {
        it("should not produce a returns section when body contains a variable with 'return' in its name", () => {
            const result = parseParameters([], ["my_return = 5"], "name");
            expect(result.returns).to.equal(undefined);
        });

        it("should not produce a yields section when body contains a variable with 'yield' in its name", () => {
            const result = parseParameters([], ["my_yield = gen()"], "name");
            expect(result.yields).to.equal(undefined);
        });

        it("should still detect a real return statement in the body", () => {
            const result = parseParameters([], ["    return value"], "name");
            expect(result.returns).to.deep.equal({ type: undefined });
        });

        it("should still detect a real yield statement in the body", () => {
            const result = parseParameters([], ["    yield value"], "name");
            expect(result.yields).to.deep.equal({ type: undefined });
        });
    });
});
