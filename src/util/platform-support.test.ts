import {
  getPlatformSupportWarning,
  isDebianBasedOsRelease,
  PLATFORM_SUPPORT_WARNING,
  printPlatformSupportWarning,
} from "./platform-support.ts";

describe("Platform support", () => {
  describe("isDebianBasedOsRelease", () => {
    it("accepts Debian", () => {
      expect(
        isDebianBasedOsRelease(
          'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nID=debian\nVERSION_ID="12"\n',
        ),
      ).toBe(true);
    });

    it("accepts derivatives via ID_LIKE", () => {
      expect(
        isDebianBasedOsRelease(
          'NAME="Ubuntu"\nID=ubuntu\nID_LIKE=debian\n',
        ),
      ).toBe(true);
      expect(
        isDebianBasedOsRelease(
          'NAME="Linux Mint"\nID=linuxmint\nID_LIKE="ubuntu debian"\n',
        ),
      ).toBe(true);
      expect(
        isDebianBasedOsRelease(
          "NAME='Pop!_OS'\nID=pop\nID_LIKE='ubuntu debian'\n",
        ),
      ).toBe(true);
    });

    it("rejects non-Debian distributions", () => {
      expect(
        isDebianBasedOsRelease(
          'NAME="Fedora Linux"\nID=fedora\nID_LIKE="rhel centos fedora"\n',
        ),
      ).toBe(false);
      expect(
        isDebianBasedOsRelease('NAME="Arch Linux"\nID=arch\n'),
      ).toBe(false);
      expect(isDebianBasedOsRelease("")).toBe(false);
    });
  });

  describe("getPlatformSupportWarning", () => {
    const debianOsRelease = "ID=debian\n";

    it("returns no warning on macOS", () => {
      expect(
        getPlatformSupportWarning({
          platform: "darwin",
          readOsRelease: () => {
            throw new Error("should not read os-release on macOS");
          },
        }),
      ).toBeNull();
    });

    it("returns no warning on Debian-based Linux", () => {
      expect(
        getPlatformSupportWarning({
          platform: "linux",
          readOsRelease: () => debianOsRelease,
        }),
      ).toBeNull();
    });

    it("returns no warning on Ubuntu", () => {
      expect(
        getPlatformSupportWarning({
          platform: "linux",
          readOsRelease: () => "ID=ubuntu\nID_LIKE=debian\n",
        }),
      ).toBeNull();
    });

    it("warns on non-Debian Linux", () => {
      expect(
        getPlatformSupportWarning({
          platform: "linux",
          readOsRelease: () => 'ID=fedora\nID_LIKE="rhel fedora"\n',
        }),
      ).toBe(PLATFORM_SUPPORT_WARNING);
    });

    it("warns when /etc/os-release is missing or unreadable on Linux", () => {
      expect(
        getPlatformSupportWarning({
          platform: "linux",
          readOsRelease: () => null,
        }),
      ).toBe(PLATFORM_SUPPORT_WARNING);
    });

    it("warns on other platforms", () => {
      expect(getPlatformSupportWarning({ platform: "win32" })).toBe(
        PLATFORM_SUPPORT_WARNING,
      );
      expect(getPlatformSupportWarning({ platform: "freebsd" })).toBe(
        PLATFORM_SUPPORT_WARNING,
      );
    });
  });

  describe("printPlatformSupportWarning", () => {
    it("prints a yellow warning to stderr on unsupported platforms", () => {
      const errorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      printPlatformSupportWarning({ platform: "win32" });

      expect(errorSpy).toHaveBeenCalledWith(
        `yellow-${PLATFORM_SUPPORT_WARNING}`,
      );
      errorSpy.mockRestore();
    });

    it("prints nothing on supported platforms", () => {
      const errorSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      printPlatformSupportWarning({ platform: "darwin" });

      expect(errorSpy).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });
  });
});
