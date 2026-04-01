import chai = require("chai");
import "mocha";

import { getFunctionName } from "../../parse";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("getFunctionName()", () => {
    it("should get the function definition from a function", () => {
        const functionDefinition = 'def Func1_3(argument, kwarg="abc"):';
        const result = getFunctionName(functionDefinition);

        expect(result).to.eql("Func1_3");
    });

    it("should get the function definition from a function with weird spacing", () => {
        const functionDefinition = 'def  Func1  (argument, kwarg="abc"):';
        const result = getFunctionName(functionDefinition);

        expect(result).to.eql("Func1");
    });

    it("should get the function name from a PEP 695 generic function", () => {
        const functionDefinition = "def process[T](x: T):";
        const result = getFunctionName(functionDefinition);
        expect(result).to.eql("process");
    });

    it("should get a Unicode function name (PEP 3131)", () => {
        const functionDefinition = "def résumé(param):";
        const result = getFunctionName(functionDefinition);

        expect(result).to.eql("résumé");
    });
});
