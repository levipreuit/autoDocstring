import {
    Argument,
    ClassAttribute,
    ClassEntry,
    Decorator,
    DocstringParts,
    Exception,
    KeywordArgument,
    MethodEntry,
    Returns,
    Yields,
} from "../docstring_parts";

export class TemplateData {
    public name: string;
    public decorators: Decorator[];
    public args: Argument[];
    public kwargs: KeywordArgument[];
    public varArgs: Argument | undefined;
    public doubleStarKwargs: Argument | undefined;
    public positionalOnlyArgs: Argument[];
    public keywordOnlyArgs: Argument[];
    public exceptions: Exception[];
    public returns: Returns;
    public yields: Yields;

    public attributes: ClassAttribute[];
    public methods: MethodEntry[];
    public classes: ClassEntry[];
    public functions: MethodEntry[];

    private includeName: boolean;
    private includeExtendedSummary: boolean;

    constructor(
        docstringParts: DocstringParts,
        guessTypes: boolean,
        includeName: boolean,
        includeExtendedSummary: boolean,
        includeVarArgs = true,
        includePosOnlyKwOnlyLabels = false,
    ) {
        this.name = docstringParts.name;
        this.decorators = docstringParts.decorators;
        this.varArgs = includeVarArgs ? docstringParts.varArgs : undefined;
        this.doubleStarKwargs = includeVarArgs ? docstringParts.doubleStarKwargs : undefined;
        this.kwargs = docstringParts.kwargs;
        this.exceptions = docstringParts.exceptions;

        if (includePosOnlyKwOnlyLabels) {
            this.positionalOnlyArgs = docstringParts.positionalOnlyArgs;
            this.keywordOnlyArgs = docstringParts.keywordOnlyArgs;
            const posOnlyVars = new Set(this.positionalOnlyArgs.map((a) => a.var));
            const kwOnlyVars = new Set(this.keywordOnlyArgs.map((a) => a.var));
            this.args = docstringParts.args.filter(
                (a) => !posOnlyVars.has(a.var) && !kwOnlyVars.has(a.var),
            );
        } else {
            this.positionalOnlyArgs = [];
            this.keywordOnlyArgs = [];
            this.args = docstringParts.args;
        }
        this.returns = docstringParts.returns;
        this.yields = docstringParts.yields;

        this.attributes = docstringParts.classAttributes ?? [];
        this.methods = docstringParts.classMethods ?? [];
        this.classes = docstringParts.moduleClasses ?? [];
        this.functions = docstringParts.moduleFunctions ?? [];

        this.includeName = includeName;
        this.includeExtendedSummary = includeExtendedSummary;

        if (!guessTypes) {
            this.removeTypes();
        }

        this.addDefaultTypePlaceholders("_type_");
    }

    public placeholder() {
        return (text: string, render: (_: string) => string): string => {
            return "${@@@:" + render(text) + "}";
        };
    }

    public summaryPlaceholder(): string {
        if (this.includeName) {
            return this.name + " ${@@@:_summary_}";
        }

        return "${@@@:_summary_}";
    }

    public extendedSummaryPlaceholder(): string {
        if (this.includeExtendedSummary) {
            return "${@@@:_extended_summary_}";
        }

        return "";
    }

    public typePlaceholder(): string {
        // Need to ignore rules because this.type only works in
        // the context of mustache applying a template
        // @ts-ignore
        return "${@@@:" + this.type + "}";
    }

    public descriptionPlaceholder(): string {
        return "${@@@:_description_}";
    }

    public argsExist(): boolean {
        return this.args.length > 0 || this.varArgs !== undefined ||
               this.positionalOnlyArgs.length > 0 || this.keywordOnlyArgs.length > 0;
    }

    public kwargsExist(): boolean {
        return this.kwargs.length > 0 || this.doubleStarKwargs !== undefined;
    }

    public parametersExist(): boolean {
        return this.args.length > 0 || this.kwargs.length > 0 ||
               this.varArgs !== undefined || this.doubleStarKwargs !== undefined ||
               this.positionalOnlyArgs.length > 0 || this.keywordOnlyArgs.length > 0;
    }

    public exceptionsExist(): boolean {
        return this.exceptions.length > 0;
    }

    public returnsExist(): boolean {
        return this.returns !== undefined;
    }

    public yieldsExist(): boolean {
        return this.yields != undefined;
    }

    public attributesExist(): boolean {
        return this.attributes.length > 0;
    }

    public methodsExist(): boolean {
        return this.methods.length > 0;
    }

    public classesExist(): boolean {
        return this.classes.length > 0;
    }

    public functionsExist(): boolean {
        return this.functions.length > 0;
    }

    private removeTypes(): void {
        for (const attr of this.attributes) {
            attr.type = undefined;
        }

        for (const arg of this.args) {
            arg.type = undefined;
        }

        for (const arg of this.positionalOnlyArgs) {
            arg.type = undefined;
        }

        for (const arg of this.keywordOnlyArgs) {
            arg.type = undefined;
        }

        for (const kwarg of this.kwargs) {
            kwarg.type = undefined;
        }

        if (this.varArgs !== undefined) {
            this.varArgs.type = undefined;
        }

        if (this.doubleStarKwargs !== undefined) {
            this.doubleStarKwargs.type = undefined;
        }

        if (this.yieldsExist()) {
            this.yields.type = undefined;
        }

        if (this.returnsExist()) {
            this.returns.type = undefined;
        }
    }

    private addDefaultTypePlaceholders(placeholder: string): void {
        for (const attr of this.attributes) {
            if (attr.type === undefined) {
                attr.type = placeholder;
            }
        }

        for (const arg of this.args) {
            if (arg.type === undefined) {
                arg.type = placeholder;
            }
        }

        for (const arg of this.positionalOnlyArgs) {
            if (arg.type === undefined) {
                arg.type = placeholder;
            }
        }

        for (const arg of this.keywordOnlyArgs) {
            if (arg.type === undefined) {
                arg.type = placeholder;
            }
        }

        for (const kwarg of this.kwargs) {
            if (kwarg.type === undefined) {
                kwarg.type = placeholder;
            }
        }

        if (this.varArgs !== undefined && this.varArgs.type === undefined) {
            this.varArgs.type = placeholder;
        }

        if (this.doubleStarKwargs !== undefined && this.doubleStarKwargs.type === undefined) {
            this.doubleStarKwargs.type = placeholder;
        }

        const returns = this.returns;
        if (returns !== undefined && returns.type === undefined) {
            returns.type = placeholder;
        }

        const yields = this.yields;
        if (yields != undefined && yields.type == undefined) {
            yields.type = placeholder;
        }
    }
}
