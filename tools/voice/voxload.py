"""Load VoxCPM2 straight onto the graphics card so system memory stays free."""
import functools, torch
import voxcpm.model.voxcpm2 as v
from voxcpm import VoxCPM
def load(path, device="cuda"):
    real, init = v.load_file, v.VoxCPM2Model.__init__
    v.load_file = lambda p, device_=device, **k: real(p, device=device)
    @functools.wraps(init)
    def on_card(self, *a, **k):
        with torch.device(device): init(self, *a, **k)
    v.VoxCPM2Model.__init__ = on_card
    try: m = VoxCPM.from_pretrained(path, load_denoiser=False, optimize=False, device=device)
    finally: v.load_file, v.VoxCPM2Model.__init__ = real, init
    torch.cuda.empty_cache()
    return m
