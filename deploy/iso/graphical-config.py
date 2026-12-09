"""Transfer confirmed wizard inputs to Subiquity and the service installer."""

import importlib.util
import json
from pathlib import Path
import sys

spec = importlib.util.spec_from_file_location(
    "wizard_handoff", Path(__file__).with_name("wizard-handoff.py")
)
handoff = importlib.util.module_from_spec(spec)
spec.loader.exec_module(handoff)

source, target = map(Path, sys.argv[1:])
result = json.loads(source.read_text())
config = result["autoinstall"]
config["packages"] = ["docker.io", "docker-compose-v2", "iputils-arping", "curl"]
config["late-commands"] = [
    "bash /cdrom/meshcentral/graphical-late.sh",
]
config["error-commands"] = [
    "echo failed > /run/meshcentral-wizard/private/phase",
]
handoff.write_private(source.with_name("meshcentral.json"), result["meshcentral"])
handoff.write_private(target, config)
source.unlink()
