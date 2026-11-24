#!/usr/bin/env bash
{
    set -e
    os=$(uname -s)

    stop_unsupported()
    {
        echo "rrivctl isn't supported on $1, so nothing was installed."
        echo "supported platforms: macOS and Debian-based Linux (Debian, Ubuntu, ...) on x86_64 or arm64"
        echo "contact admin for support"
        exit 1
    }

    case "$os" in
        Linux) os="linux" ;;
        Darwin) os="macos" ;;
        *) stop_unsupported "this operating system ($os)" ;;
    esac

    arch=$(uname -m)

    case "$arch" in
        x86_64) arch="x64" ;;
        aarch64) arch="arm64" ;;
        arm64) arch="arm64";;
        *) stop_unsupported "this architecture ($arch)" ;;
    esac

    # Set for a platform rrivctl installs on but isn't tested on; shown once installed.
    partial_support=""

    if [[ $os == "linux" ]]; then
        os_release=/etc/os-release
        distro=""
        distro_like=""
        if [[ -r $os_release ]]; then
            distro=$(sed -n 's/^ID=//p' $os_release | tr -d "\"'")
            distro_like=$(sed -n 's/^ID_LIKE=//p' $os_release | tr -d "\"'")
        fi

        # The binaries are built against glibc, so they can't start on Alpine.
        if [[ $distro == "alpine" ]]; then
            stop_unsupported "Alpine Linux"
        fi

        case " $distro $distro_like " in
            *" debian "*|*" ubuntu "*) ;;
            *) partial_support="${distro:-this Linux distribution} isn't Debian-based" ;;
        esac

        if grep -qsi microsoft /proc/version; then
            partial_support="WSL doesn't give Linux direct access to USB devices, so connecting to a board needs extra setup (e.g. usbipd)"
        fi
    fi

    INSTALL_DIR="$HOME/.rriv/.rrivctl"

    if [[ ! -d $INSTALL_DIR ]]; then
        mkdir -p $INSTALL_DIR
    fi
    
    app_location="$INSTALL_DIR/rrivctl"
    temp_app_location="$INSTALL_DIR/rrivctl.new"
    old_app_location="$INSTALL_DIR/rrivctl.old"

    if [[ -z "$1" ]]; then
        download_url=https://github.com/rrivirr/rriv-ctl/releases/latest/download/rriv-cli-$os-$arch
    else
        download_url=https://github.com/rrivirr/rriv-ctl/releases/download/$1/rriv-cli-$os-$arch
    fi

    curl --proto '=https' --tlsv1.2 --progress-bar -fSLo $temp_app_location $download_url
    if [[ -f $app_location ]] ; then 
        mv $app_location $old_app_location 
    fi

    mv $temp_app_location $app_location
    chmod +x $app_location

    prev_line_to_add="alias rrivctlv2=$app_location"
    line_to_add="rrivctlv2()"
    shell=".bashrc"
    if [[ ${SHELL#*zsh} != $SHELL ]]; then
        shell=".zshrc"
    fi
    shell_rc="$HOME/$shell"

    add_lines_to_shrc()
    {
        cat >> $shell_rc <<EOL

function rrivctlv2() {
    $app_location "\$@"
}
EOL

        source $shell_rc || true
    }
    
    rm_prev_alias()
    {
        if [[ ${SHELL#*zsh} != $SHELL ]]; then
            sed -i '' "/alias rrivctlv2=/d" $shell_rc
        else 
            sed -i "/alias rrivctlv2=/d" $shell_rc
        fi
    }

    grep -qsFx "$prev_line_to_add" $shell_rc  && rm_prev_alias
    grep -qsF "$line_to_add" $shell_rc || add_lines_to_shrc


    echo "success"

    if [[ -n $partial_support ]]; then
        echo
        echo "warning: rrivctl is only partly supported on this platform: $partial_support."
        echo "it's installed, but results might not be stable. rrivctl is tested on macOS and Debian-based Linux."
    fi
}