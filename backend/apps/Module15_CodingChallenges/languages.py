"""The languages a coding challenge can be written in.

One place for everything that differs per language: the label, the editor mode the frontend uses, the file the code is
saved as, how the local runner compiles and runs it, the Judge0 language id, and the starting code. SQL is special: the
candidate writes a query, and the challenge carries the tables (see `execution`).
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    id: str
    label: str
    editor: str  # the mode the frontend editor loads
    filename: str
    judge0_id: int
    starter: str
    is_sql: bool = False


PYTHON_STARTER = '''import sys


def main():
    data = sys.stdin.read().split()
    # Read the input here and print the answer.


if __name__ == "__main__":
    main()
'''

JAVASCRIPT_STARTER = '''const lines = require("fs").readFileSync(0, "utf8").split("\\n");

function main() {
  // Read the input from `lines` and print the answer with console.log.
}

main();
'''

TYPESCRIPT_STARTER = '''import { readFileSync } from "fs";

const lines: string[] = readFileSync(0, "utf8").split("\\n");

function main(): void {
  // Read the input from `lines` and print the answer with console.log.
}

main();
'''

JAVA_STARTER = '''import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        // Read the input with `in` and print the answer with System.out.println.
    }
}
'''

CPP_STARTER = '''#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    // Read the input with cin and print the answer with cout.
    return 0;
}
'''

SQL_STARTER = "-- Write one SELECT query that answers the question.\nSELECT 1;\n"

LANGUAGES = {
    lang.id: lang
    for lang in (
        Language("python", "Python", "python", "main.py", 92, PYTHON_STARTER),
        Language("javascript", "JavaScript", "javascript", "main.js", 93, JAVASCRIPT_STARTER),
        Language("typescript", "TypeScript", "typescript", "main.ts", 94, TYPESCRIPT_STARTER),
        Language("java", "Java", "java", "Main.java", 62, JAVA_STARTER),
        Language("cpp", "C++", "cpp", "main.cpp", 105, CPP_STARTER),
        Language("sql", "SQL", "sql", "query.sql", 82, SQL_STARTER, is_sql=True),
    )
}

LANGUAGE_CHOICES = [(lang.id, lang.label) for lang in LANGUAGES.values()]


def get(language_id):
    return LANGUAGES[language_id]
