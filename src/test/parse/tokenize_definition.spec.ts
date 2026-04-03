import chai = require("chai");
import "mocha";
import { tokenizeDefinition } from "../../parse/tokenize_definition";

chai.config.truncateThreshold = 0;
const expect = chai.expect;

describe("tokenizeDefinition()", () => {
    it("should tokenize a simple function definition string into its parameters", () => {
        const functionDefinition = 'def func(argument, kwarg="abc"):';
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["argument", 'kwarg="abc"']);
    });

    it("should tokenize a multiline definition", () => {
        const functionDefinition = "def func(arg1,\n arg2,\n arg3):";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["arg1", "arg2", "arg3"]);
    });

    it("should tokenize parameters with tuples, lists and dicts", () => {
        const functionDefinition =
            'def func(kwarg1=(1), kwarg2=["1", "2"], kwarg3={"key1": 1, "key2": 2}):';
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members([
            "kwarg1=(1)",
            'kwarg2=["1", "2"]',
            'kwarg3={"key1": 1, "key2": 2}',
        ]);
    });

    it("should tokenize parentheses in quotes correctly", () => {
        const functionDefinition = 'def func(kwarg1="(abc):", kwarg2=\'[]]\', kwarg3="}}"):';
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(['kwarg1="(abc):"', "kwarg2='[]]'", 'kwarg3="}}"']);
    });

    it("should remove top level whitespace", () => {
        const functionDefinition = 'def func( kwarg1 = 1 , \narg, \targ2, kwarg2="\t\n "):';
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["kwarg1=1", "arg", "arg2", 'kwarg2="\t\n "']);
    });

    it("should handle weird but valid spacing", () => {
        const functionDefinition = "def func   (    kwarg = 1) :";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["kwarg=1"]);
    });

    it("should handle triple-quoted strings containing same-type inner quotes", () => {
        const functionDefinition = 'def func(kwarg="""a "b" c"""):';
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(['kwarg="""a "b" c"""']);
    });

    it("should handle backslash-escaped quotes in defaults", () => {
        const functionDefinition = 'def func(kwarg="he said \\"hello\\""):';
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(['kwarg="he said \\"hello\\""']);
    });

    it("should handle a triple-double-quote value inside single-quoted default", () => {
        const functionDefinition = "def func(kwarg='\"\"\"'):";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["kwarg='\"\"\"'"]);
    });

    it("should handle string literals", () => {
        const functionDefinition = 'def func(kwarg = """\nsomething\n""") :';
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(['kwarg="""\nsomething\n"""']);
    });

    it("should tokenize pep484 parameter and return types", () => {
        const functionDefinition = "def func(arg: string, arg2: Callable[[], str]) -> str:";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["arg:string", "arg2:Callable[[], str]", "-> str"]);
    });

    it("should tokenize pep604 parameter and return types", () => {
        const functionDefinition =
            "def func(arg: int | float | str, arg2: dict[str, str] | list[str]) -> int | float | str:";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members([
            "arg:int | float | str",
            "arg2:dict[str, str] | list[str]",
            "-> int | float | str",
        ]);
    });

    it("should tokenize pep484 return types", () => {
        const functionDefinition = "def func() -> str:";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["-> str"]);
    });

    it("should tokenize Literal types", () => {
        const functionDefinition = `def func(x: Literal["r", "w", "a"]) -> Literal[1, 2, 3]:`;
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members([`x:Literal["r", "w", "a"]`, `-> Literal[1, 2, 3]`]);
    });

    it("should tokenize tuple return types", () => {
        const functionDefinition = "def func(a: int) -> (int, str):";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["a:int", "-> (int, str)"]);
    });

    it("should tokenize starred return types", () => {
        const functionDefinition = "def func() -> tuple[*Ts]:";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["-> tuple[*Ts]"]);
    });

    it("should tokenize PEP 695 generic function with single type param", () => {
        const functionDefinition = "def func[T](x: T) -> T:";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["x:T", "-> T"]);
    });

    it("should tokenize PEP 695 generic function with multiple type params", () => {
        const functionDefinition = "def func[T, U](x: T, y: U):";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["x:T", "y:U"]);
    });

    it("should tokenize PEP 695 generic function with bounded type param", () => {
        const functionDefinition = "def func[T: int](x: T):";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["x:T"]);
    });

    it("should split class definition arguments", () => {
        const functionDefinition = "class abc_c(arg, arg_2):";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["arg", "arg_2"]);
    });

    it("should return an empty array if no definition is found", () => {
        const functionDefinition = "garbage";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.lengthOf(0);
    });

    it("should tokenize a Unicode function name (PEP 3131)", () => {
        const functionDefinition = "def résumé(param):";
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["param"]);
    });

    it("should ignore comments at the end of the definition", () => {
        const functionDefinition = "def abc_c(arg, arg_2): # Something";
        const result = tokenizeDefinition(functionDefinition);

        expect(result).to.have.ordered.members(["arg", "arg_2"]);
    });

    it("should ignore inline comments in a multiline definition (PR #280)", () => {
        const functionDefinition = `def abc_c(\n    arg, # first param\n    arg_2, # second param\n    arg_3 # third param\n    ):`;
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["arg", "arg_2", "arg_3"]);
    });

    it("should ignore a comment on the final parameter line with no trailing newline (PR #280 bug fix)", () => {
        const functionDefinition = `def func(\n    arg # comment with no newline):`;
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(["arg"]);
    });

    it("should tokenize return type with quoted forward reference inside brackets (issue #248)", () => {
        const result = tokenizeDefinition('def foo(x: int, y: str) -> Iterable["ForwardRef"]:');
        expect(result).to.have.ordered.members(["x:int", "y:str", '-> Iterable["ForwardRef"]']);
    });

    it("should tokenize return type with single-quoted forward reference inside brackets (issue #248)", () => {
        const result = tokenizeDefinition("def foo(x: int) -> Optional['MyClass']:");
        expect(result).to.have.ordered.members(["x:int", "-> Optional['MyClass']"]);
    });

    it("should preserve spaces inside ternary/conditional default values (issue #286)", () => {
        const functionDefinition =
            'def func(name="John" if is_administrator else "Jamy"):';
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(['name="John" if is_administrator else "Jamy"']);
    });

    it("should preserve spaces in multi-word conditional default with type hint (issue #286)", () => {
        const functionDefinition =
            'def func(x: str = "yes" if flag else "no"):';
        const result = tokenizeDefinition(functionDefinition);
        expect(result).to.have.ordered.members(['x:str="yes" if flag else "no"']);
    });
});
