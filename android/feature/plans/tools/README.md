Golden files for the plans tests, made by running the web app's own code in Node (from the repo root):

    TZ=America/Chicago node android/feature/plans/tools/memsched-golden.js $PWD/bibley-memory-verse.js > android/feature/plans/src/test/resources/plans/memsched-golden.json
    TZ=America/Chicago node android/feature/plans/tools/plans-golden.js $PWD > android/feature/plans/src/test/resources/plans/plans-golden.json
    TZ=America/Chicago node android/feature/plans/tools/planmaker-golden.js $PWD > android/feature/plans/src/test/resources/plans/planmaker-golden.json

Re-run them when the web's scheduler, plan maker, plans, Advent table or verse-of-the-day list change; the JVM tests then show
what the Kotlin port has to follow.
