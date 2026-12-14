# Development locality highlighting

The [archived patch](locality-highlight.patch) restores neon yellow matching road sections, blue road selection and road picking from zoom 12 in development. It includes the segment splitter, its test and the cache generator.

From the project root, check compatibility before applying it.

    git apply --check archive/locality-highlight.patch
    git apply archive/locality-highlight.patch
    npm run dev

The development startup script generates the ignored cache in `.data-dev/localities` using the current locality data. Sections are classified at intervals of up to 30 metres. The selected road stays blue. Closing road details clears the yellow overlay.
