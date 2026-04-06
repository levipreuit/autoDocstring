import chai = require("chai");
import "mocha";

import {
    buildLocalClassMap,
    detectClassType,
    extractBaseNames,
    isKnownDataclassBase,
} from "../../parse/class_type_detector";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("buildLocalClassMap()", () => {
    it("should map a simple class to its bases", () => {
        const lines = ["class Foo(BaseModel):"];
        const map = buildLocalClassMap(lines);
        expect(map.get("Foo")).to.eql(["BaseModel"]);
    });

    it("should handle multiple base classes", () => {
        const lines = ["class Foo(Base1, Base2):"];
        const map = buildLocalClassMap(lines);
        expect(map.get("Foo")).to.eql(["Base1", "Base2"]);
    });

    it("should strip type parameters from generic bases", () => {
        const lines = ["class Foo(Generic[T], Base):"];
        const map = buildLocalClassMap(lines);
        // Generic[T] -> Generic (stripped); Base unchanged
        expect(map.get("Foo")).to.eql(["Generic", "Base"]);
    });

    it("should strip module prefixes from dotted names", () => {
        const lines = ["class Foo(pydantic.BaseModel):"];
        const map = buildLocalClassMap(lines);
        expect(map.get("Foo")).to.eql(["BaseModel"]);
    });

    it("should handle classes with no bases", () => {
        const lines = ["class Foo:"];
        const map = buildLocalClassMap(lines);
        expect(map.get("Foo")).to.eql([]);
    });

    it("should build a multi-class map", () => {
        const lines = [
            "class Base(BaseModel):",
            "class Child(Base):",
        ];
        const map = buildLocalClassMap(lines);
        expect(map.get("Base")).to.eql(["BaseModel"]);
        expect(map.get("Child")).to.eql(["Base"]);
    });
});

describe("isKnownDataclassBase()", () => {
    it("should return true for direct known base", () => {
        const map = new Map<string, string[]>();
        expect(isKnownDataclassBase("BaseModel", map)).to.equal(true);
        expect(isKnownDataclassBase("BaseSettings", map)).to.equal(true);
        expect(isKnownDataclassBase("SQLModel", map)).to.equal(true);
        expect(isKnownDataclassBase("Struct", map)).to.equal(true);
    });

    it("should return false for unknown base with no local map entry", () => {
        const map = new Map<string, string[]>();
        expect(isKnownDataclassBase("SomeRandomClass", map)).to.equal(false);
    });

    it("should resolve one level of indirection", () => {
        const map = new Map([["CoreBase", ["BaseModel"]]]);
        expect(isKnownDataclassBase("CoreBase", map)).to.equal(true);
    });

    it("should resolve three levels of indirection", () => {
        const map = new Map([
            ["CoreDBSettings", ["BaseSettings"]],
            ["SqlDBSettings", ["CoreDBSettings"]],
        ]);
        expect(isKnownDataclassBase("SqlDBSettings", map)).to.equal(true);
    });

    it("should handle cycles without infinite recursion", () => {
        const map = new Map([
            ["A", ["B"]],
            ["B", ["A"]],
        ]);
        expect(isKnownDataclassBase("A", map)).to.equal(false);
    });
});

describe("extractBaseNames()", () => {
    it("should extract base names from a class definition", () => {
        expect(extractBaseNames("class Foo(Base1, Base2):")).to.eql(["Base1", "Base2"]);
    });

    it("should return empty array when no bases", () => {
        expect(extractBaseNames("class Foo:")).to.eql([]);
    });

    it("should strip type parameters", () => {
        expect(extractBaseNames("class Foo(Generic[T]):")).to.eql(["Generic"]);
    });
});

describe("detectClassType()", () => {
    it("should detect @dataclass decorator", () => {
        const map = new Map<string, string[]>();
        expect(detectClassType("class Foo:", ["dataclass"], map)).to.equal("dataclass");
        expect(detectClassType("class Foo:", ["dataclasses.dataclass"], map)).to.equal("dataclass");
    });

    it("should detect attrs decorators", () => {
        const map = new Map<string, string[]>();
        expect(detectClassType("class Foo:", ["attrs.define"], map)).to.equal("attrs");
        expect(detectClassType("class Foo:", ["attr.s"], map)).to.equal("attrs");
        expect(detectClassType("class Foo:", ["attrs.frozen"], map)).to.equal("attrs");
    });

    it("should detect pydantic via direct BaseModel base", () => {
        const map = new Map<string, string[]>();
        expect(detectClassType("class Foo(BaseModel):", [], map)).to.equal("pydantic");
    });

    it("should detect pydantic via transitive base class (same-file)", () => {
        const map = new Map([
            ["CoreDBSettings", ["BaseSettings"]],
            ["SqlDBSettings", ["CoreDBSettings"]],
        ]);
        expect(detectClassType("class SqlDBSettings(CoreDBSettings):", [], map)).to.equal("pydantic");
    });

    it("should return plain when no special class type detected", () => {
        const map = new Map<string, string[]>();
        expect(detectClassType("class Foo(SomeBase):", [], map)).to.equal("plain");
    });

    it("should prioritize dataclass over pydantic base", () => {
        // Unusual but: @dataclass on a pydantic base → dataclass wins
        const map = new Map([["Parent", ["BaseModel"]]]);
        expect(detectClassType("class Foo(Parent):", ["dataclass"], map)).to.equal("dataclass");
    });
});
