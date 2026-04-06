import chai = require("chai");
import "mocha";

import { parseClass } from "../../parse/parse_class";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

// Helper: build a minimal document with the class definition at line 0 and
// the docstring trigger on line 1.
function doc(lines: string[]): { document: string; positionLine: number } {
    return { document: lines.join("\n"), positionLine: 1 };
}

describe("parseClass()", () => {
    describe("plain class", () => {
        it("should extract args and kwargs from __init__", () => {
            const { document, positionLine } = doc([
                "class Foo:",
                '    """',
                "    def __init__(self, x: int, y: str = 'default'):",
                "        self.x = x",
            ]);
            const result = parseClass("class Foo:", document, positionLine);
            expect(result.contextType).to.equal("class");
            expect(result.classType).to.equal("plain");
            expect(result.args).to.have.lengthOf(1);
            expect(result.args[0].var).to.equal("x");
            expect(result.kwargs).to.have.lengthOf(1);
            expect(result.kwargs[0].var).to.equal("y");
        });

        it("should return empty args when there is no __init__", () => {
            const { document, positionLine } = doc([
                "class Empty:",
                '    """',
            ]);
            const result = parseClass("class Empty:", document, positionLine);
            expect(result.args).to.eql([]);
            expect(result.kwargs).to.eql([]);
        });

        it("should not include exceptions or returns", () => {
            const { document, positionLine } = doc([
                "class Foo:",
                '    """',
                "    def __init__(self) -> None:",
                "        raise ValueError('bad')",
            ]);
            const result = parseClass("class Foo:", document, positionLine);
            expect(result.exceptions).to.eql([]);
            expect(result.returns).to.equal(undefined);
        });

        it("should collect class-level annotations as attributes", () => {
            const { document, positionLine } = doc([
                "class Foo:",
                '    """',
                "    count: int = 0",
            ]);
            const result = parseClass("class Foo:", document, positionLine);
            expect(result.classAttributes).to.have.lengthOf(1);
            expect(result.classAttributes[0].var).to.equal("count");
        });

        it("should list public methods (non-dunder)", () => {
            const { document, positionLine } = doc([
                "class Foo:",
                '    """',
                "    def __init__(self): pass",
                "    def public_method(self): pass",
                "    def _private(self): pass",
            ]);
            const result = parseClass("class Foo:", document, positionLine);
            // __init__ excluded (dunder); _private included (not dunder, starts with _ but NOT excluded by rule)
            const names = result.classMethods.map((m) => m.name);
            expect(names).to.include("public_method");
            expect(names).to.include("_private");
            expect(names).to.not.include("__init__");
        });
    });

    describe("dataclass", () => {
        it("should extract fields from class body annotations", () => {
            const { document } = doc([
                "@dataclass",
                "class Point:",
                '    """',
                "    x: float",
                "    y: float",
                "    z: float = 0.0",
            ]);
            const result = parseClass("class Point:", document, 2);
            expect(result.contextType).to.equal("class");
            expect(result.classType).to.equal("dataclass");
            expect(result.args.map((a) => a.var)).to.eql(["x", "y"]);
            expect(result.kwargs.map((k) => k.var)).to.eql(["z"]);
            expect(result.kwargs[0].default).to.equal("0.0");
        });

        it("should skip ClassVar fields", () => {
            const { document } = doc([
                "@dataclass",
                "class Counter:",
                '    """',
                "    count: ClassVar[int] = 0",
                "    value: int = 0",
            ]);
            const result = parseClass("class Counter:", document, 2);
            expect(result.args).to.eql([]);
            expect(result.kwargs.map((k) => k.var)).to.eql(["value"]);
        });

        it("should skip field(init=False) fields", () => {
            const { document } = doc([
                "@dataclass",
                "class Foo:",
                '    """',
                "    x: int",
                "    computed: int = field(init=False, default=0)",
            ]);
            const result = parseClass("class Foo:", document, 2);
            expect(result.args.map((a) => a.var)).to.eql(["x"]);
            expect(result.kwargs).to.eql([]);
        });

        it("should extract default from field(default=X)", () => {
            const { document } = doc([
                "@dataclass",
                "class Foo:",
                '    """',
                "    x: int = field(default=42)",
            ]);
            const result = parseClass("class Foo:", document, 2);
            expect(result.kwargs[0].default).to.equal("42");
        });

        it("should handle InitVar fields as required args", () => {
            const { document } = doc([
                "@dataclass",
                "class Processed:",
                '    """',
                "    raw: InitVar[str]",
            ]);
            const result = parseClass("class Processed:", document, 2);
            expect(result.args[0].var).to.equal("raw");
            expect(result.args[0].type).to.equal("str");
        });
    });

    describe("pydantic model", () => {
        it("should extract fields from BaseModel subclass", () => {
            const { document, positionLine } = doc([
                "class UserModel(BaseModel):",
                '    """',
                "    name: str",
                "    age: int = 0",
            ]);
            const result = parseClass("class UserModel(BaseModel):", document, positionLine);
            expect(result.classType).to.equal("pydantic");
            expect(result.args.map((a) => a.var)).to.eql(["name"]);
            expect(result.kwargs.map((k) => k.var)).to.eql(["age"]);
        });

        it("should treat Field(...) as a required arg", () => {
            const { document, positionLine } = doc([
                "class Foo(BaseModel):",
                '    """',
                "    email: str = Field(..., description='User email')",
            ]);
            const result = parseClass("class Foo(BaseModel):", document, positionLine);
            expect(result.args.map((a) => a.var)).to.eql(["email"]);
            expect(result.kwargs).to.eql([]);
        });

        it("should skip private fields starting with _", () => {
            const { document, positionLine } = doc([
                "class Foo(BaseModel):",
                '    """',
                "    public: str",
                "    _private: str = 'secret'",
            ]);
            const result = parseClass("class Foo(BaseModel):", document, positionLine);
            expect(result.args.map((a) => a.var)).to.eql(["public"]);
        });

        it("should skip model_config assignment", () => {
            const { document, positionLine } = doc([
                "class Foo(BaseModel):",
                '    """',
                "    name: str",
                "    model_config: Any = ConfigDict()",
            ]);
            const result = parseClass("class Foo(BaseModel):", document, positionLine);
            const allNames = [
                ...result.args.map((a) => a.var),
                ...result.kwargs.map((k) => k.var),
            ];
            expect(allNames).to.not.include("model_config");
        });

        it("should resolve transitive inheritance (BaseSettings → CoreDB → SqlDB)", () => {
            const document = [
                "class CoreDBSettings(BaseSettings):",
                "    host: str",
                "",
                "class SqlDBSettings(CoreDBSettings):",
                '    """',
                "    port: int = 5432",
            ].join("\n");
            const result = parseClass("class SqlDBSettings(CoreDBSettings):", document, 4);
            expect(result.classType).to.equal("pydantic");
            expect(result.kwargs.map((k) => k.var)).to.eql(["port"]);
        });
    });

    describe("attrs class", () => {
        it("should detect @attrs.define and extract fields", () => {
            const document = [
                "@attrs.define",
                "class MyClass:",
                '    """',
                "    x: int",
                "    y: str = 'default'",
            ].join("\n");
            const result = parseClass("class MyClass:", document, 2);
            expect(result.classType).to.equal("attrs");
            expect(result.args.map((a) => a.var)).to.eql(["x"]);
            expect(result.kwargs.map((k) => k.var)).to.eql(["y"]);
        });

        it("should extract default from attrs.field(default=X)", () => {
            const document = [
                "@attrs.define",
                "class Foo:",
                '    """',
                "    x: int = attrs.field(default=10)",
            ].join("\n");
            const result = parseClass("class Foo:", document, 2);
            expect(result.kwargs[0].default).to.equal("10");
        });

        it("should skip attrs.field(init=False)", () => {
            const document = [
                "@attrs.define",
                "class Foo:",
                '    """',
                "    x: int",
                "    internal: int = attrs.field(init=False, default=0)",
            ].join("\n");
            const result = parseClass("class Foo:", document, 2);
            expect(result.args.map((a) => a.var)).to.eql(["x"]);
            expect(result.kwargs).to.eql([]);
        });
    });

    describe("findClassLine edge cases", () => {
        it("should produce no decorators when positionLine is 0 (nothing above cursor)", () => {
            const document = "class Foo:\n    \"\"\"";
            const result = parseClass("class Foo:", document, 0);
            expect(result.decorators).to.eql([]);
        });
    });

    describe("pydantic Field() first positional arg", () => {
        it("should extract a literal default from Field('value')", () => {
            const document = [
                "class Model(BaseModel):",
                '    """',
                "    email: str = Field('admin@example.com')",
            ].join("\n");
            const result = parseClass("class Model(BaseModel):", document, 1);
            expect(result.kwargs.map((k) => k.var)).to.include("email");
            const emailKwarg = result.kwargs.find((k) => k.var === "email");
            expect(emailKwarg?.default).to.equal("'admin@example.com'");
        });
    });

    describe("parseClassMethods decorator handling", () => {
        it("should include methods with non-validator decorators", () => {
            const { document, positionLine } = doc([
                "class Foo:",
                '    """',
                "    @property",
                "    def name(self): return self._name",
            ]);
            const result = parseClass("class Foo:", document, positionLine);
            expect(result.classMethods.map((m) => m.name)).to.include("name");
        });

        it("should exclude pydantic validator methods", () => {
            const document = [
                "class Model(BaseModel):",
                '    """',
                "    name: str",
                "    @validator('name')",
                "    def validate_name(cls, v): return v",
                "    def public_method(self): pass",
            ].join("\n");
            const result = parseClass("class Model(BaseModel):", document, 1);
            const names = result.classMethods.map((m) => m.name);
            expect(names).to.not.include("validate_name");
            expect(names).to.include("public_method");
        });
    });
});
