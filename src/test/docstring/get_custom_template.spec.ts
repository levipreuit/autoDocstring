import chai = require("chai");
import "mocha";
import * as os from "os";

import { getCustomTemplate } from "../../docstring/get_template";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("getCustomTemplate()", () => {
    context("when given a path for a template file", () => {
        it("should return the string in the file", () => {
            const result = getCustomTemplate(__dirname + "/custom_template_test.mustache");

            expect(result).to.contain("Custom Docstring Template");
        });
    });

    context("path expansion (issue #301)", () => {
        it("should expand ~ to the home directory", () => {
            const home = os.homedir();
            const absPath = __dirname + "/custom_template_test.mustache";
            // Build a ~ path only if the absolute path starts with home
            if (absPath.startsWith(home)) {
                const tildeePath = "~" + absPath.slice(home.length);
                const result = getCustomTemplate(tildeePath);
                expect(result).to.contain("Custom Docstring Template");
            }
        });

        it("should expand $VAR environment variable in path", () => {
            process.env.TEST_TEMPLATE_DIR = __dirname;
            const result = getCustomTemplate("$TEST_TEMPLATE_DIR/custom_template_test.mustache");
            expect(result).to.contain("Custom Docstring Template");
            delete process.env.TEST_TEMPLATE_DIR;
        });

        it("should expand %VAR% Windows-style environment variable in path", () => {
            process.env.TEST_TEMPLATE_DIR2 = __dirname;
            const result = getCustomTemplate("%TEST_TEMPLATE_DIR2%/custom_template_test.mustache");
            expect(result).to.contain("Custom Docstring Template");
            delete process.env.TEST_TEMPLATE_DIR2;
        });

        it("should fall back to the original $VAR token when the variable is not set", () => {
            delete process.env.AUTODOC_NONEXISTENT_VAR;
            expect(() =>
                getCustomTemplate("$AUTODOC_NONEXISTENT_VAR/no/such/file.mustache"),
            ).to.throw();
        });

        it("should fall back to the original %VAR% token when the variable is not set", () => {
            delete process.env.AUTODOC_NONEXISTENT_VAR;
            expect(() =>
                getCustomTemplate("%AUTODOC_NONEXISTENT_VAR%/no/such/file.mustache"),
            ).to.throw();
        });
    });
});
