#!/usr/bin/env bash
{
    set -e
    platform_warning="Note: rrivctl may not be completely supported on this platform. See https://rriv.org/unsupported"

    warn_platform_support() {
        if [[ -t 2 ]]; then
            printf '\033[33m%s\033[0m\n' "$platform_warning" >&2
        else
            printf '%s\n' "$platform_warning" >&2
        fi
    }

    is_debian_based_linux() {
        local os_release_file="${RRIVCTL_OS_RELEASE_FILE:-/etc/os-release}"
        if [[ ! -r "$os_release_file" ]]; then
            return 1
        fi

        local id=""
        local id_like=""
        local key=""
        local value=""
        while IFS='=' read -r key value || [[ -n "$key" ]]; do
            case "$key" in
                ID|ID_LIKE)
                    value="${value%\"}"
                    value="${value#\"}"
                    value="${value%\'}"
                    value="${value#\'}"
                    value="$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')"
                    if [[ "$key" == "ID" ]]; then
                        id="$value"
                    else
                        id_like="$value"
                    fi
                    ;;
            esac
        done < "$os_release_file"

        if [[ "$id" == "debian" ]]; then
            return 0
        fi

        local token
        for token in $id_like; do
            if [[ "$token" == "debian" ]]; then
                return 0
            fi
        done

        return 1
    }

    os=$(uname -s)

    case "$os" in
        Linux) os="linux" ;;
        Darwin) os="macos" ;;
        *) os="Unsupported OS";;
    esac

    if [[ $os == 'Unsupported OS' ]]; then
        echo "auto installation not supported with operating system"
        warn_platform_support
        exit 1
    fi

    if [[ $os == 'linux' ]] && ! is_debian_based_linux; then
        warn_platform_support
    fi

    arch=$(uname -m)

    case "$arch" in
        x86_64) arch="x64" ;;
        aarch64) arch="arm64" ;;
        arm64) arch="arm64";;
        *) arch="Unsupported Architecture";;
    esac

    if [[ $arch == "Unsupported Architecture" ]]; then
        echo "auto installation not supported with architecture"
        echo "contact admin for support"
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

        source $shell_rc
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
}