if [ -t 0 ] && [ -t 1 ] && [ ! -e /opt/meshcentral/.installation-complete ]; then
    printf '\nTo configure MeshCentral, run:\n  sudo /opt/meshcentral-installer/setup.sh\n\n'
fi
