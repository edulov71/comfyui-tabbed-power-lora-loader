"""Tabbed Power Lora Loader.

A separate node that keeps the serialized contract of rgthree-comfy's
Power Lora Loader (`lora_1`...{on, lora, strength, strengthTwo}). The frontend
adds a tab view; the backend is the same lora application logic.

The loader and filename resolver are adapted from rgthree-comfy (MIT,
Copyright (c) 2023 Regis Gaughan, III).
"""

import os
from typing import Union

import folder_paths
from nodes import LoraLoader


class AnyType(str):
    """A type that accepts any input. Credit: pythongosssss."""

    def __ne__(self, __value: object) -> bool:
        return False


any_type = AnyType("*")


class FlexibleOptionalInputType(dict):
    """Accept any number of dynamic inputs while declaring the known ones."""

    def __init__(self, type, data: Union[dict, None] = None):
        self.type = type
        self.data = data
        if self.data is not None:
            for key, value in self.data.items():
                self[key] = value

    def __getitem__(self, key):
        if self.data is not None and key in self.data:
            return self.data[key]
        return (self.type,)

    def __contains__(self, key):
        return True


def get_lora_by_filename(file_path: str, lora_paths=None):
    """Resolve a lora name the same way rgthree does, including fuzzy matches."""
    lora_paths = lora_paths if lora_paths is not None else folder_paths.get_filename_list("loras")

    if file_path in lora_paths:
        return file_path

    lora_paths_no_ext = [os.path.splitext(x)[0] for x in lora_paths]
    if file_path in lora_paths_no_ext:
        return lora_paths[lora_paths_no_ext.index(file_path)]

    file_path_force_no_ext = os.path.splitext(file_path)[0]
    if file_path_force_no_ext in lora_paths_no_ext:
        return lora_paths[lora_paths_no_ext.index(file_path_force_no_ext)]

    lora_filenames_only = [os.path.basename(x) for x in lora_paths]
    if file_path in lora_filenames_only:
        return lora_paths[lora_filenames_only.index(file_path)]

    file_path_force_filename = os.path.basename(file_path)
    if file_path_force_filename in lora_filenames_only:
        return lora_paths[lora_filenames_only.index(file_path_force_filename)]

    lora_filenames_and_no_ext = [os.path.splitext(os.path.basename(x))[0] for x in lora_paths]
    if file_path in lora_filenames_and_no_ext:
        return lora_paths[lora_filenames_and_no_ext.index(file_path)]

    file_path_force_filename_and_no_ext = os.path.splitext(os.path.basename(file_path))[0]
    if file_path_force_filename_and_no_ext in lora_filenames_and_no_ext:
        return lora_paths[lora_filenames_and_no_ext.index(file_path_force_filename_and_no_ext)]

    return None


class TabbedPowerLoraLoader:
    """Apply any number of LoRAs from a dynamic `lora_*` input list."""

    NAME = "Tabbed Power Lora Loader"
    CATEGORY = "loaders"

    @classmethod
    def INPUT_TYPES(cls):  # pylint: disable=invalid-name
        return {
            "required": {},
            "optional": FlexibleOptionalInputType(
                type=any_type,
                data={
                    "model": ("MODEL",),
                    "clip": ("CLIP",),
                },
            ),
            "hidden": {},
        }

    RETURN_TYPES = ("MODEL", "CLIP")
    RETURN_NAMES = ("MODEL", "CLIP")
    FUNCTION = "load_loras"

    def load_loras(self, model=None, clip=None, **kwargs):
        for key, value in kwargs.items():
            key = key.upper()
            if not key.startswith("LORA_") or not isinstance(value, dict):
                continue
            if "on" not in value or "lora" not in value or "strength" not in value:
                continue
            strength_model = value["strength"]
            strength_clip = value["strengthTwo"] if "strengthTwo" in value else None
            if clip is None:
                strength_clip = 0
            else:
                strength_clip = strength_clip if strength_clip is not None else strength_model
            if value["on"] and (strength_model != 0 or strength_clip != 0):
                lora = get_lora_by_filename(value["lora"])
                if model is not None and lora is not None:
                    model, clip = LoraLoader().load_lora(
                        model, clip, lora, strength_model, strength_clip
                    )
        return (model, clip)

    @classmethod
    def get_enabled_loras_from_prompt_node(cls, prompt_node: dict) -> list[dict[str, Union[str, float]]]:
        """Read enabled LoRAs from a prompt node. Keeps PowerPuter-style helpers possible."""
        result = []
        for name, lora in prompt_node.get("inputs", {}).items():
            if not name.startswith("lora_") or not isinstance(lora, dict) or not lora.get("on"):
                continue
            lora_file = get_lora_by_filename(lora.get("lora"))
            if lora_file is None:
                continue
            item = {
                "name": lora["lora"],
                "strength": lora["strength"],
                "path": folder_paths.get_full_path("loras", lora_file),
            }
            if "strengthTwo" in lora:
                item["strength_clip"] = lora["strengthTwo"]
            result.append(item)
        return result


NODE_CLASS_MAPPINGS = {
    "TabbedPowerLoraLoader": TabbedPowerLoraLoader,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "TabbedPowerLoraLoader": "Tabbed Power Lora Loader",
}