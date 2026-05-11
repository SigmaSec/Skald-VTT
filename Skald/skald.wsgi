#!/usr/bin/python3.11
import sys
import os

sys.path.insert(0,"/var/www/skald")
os.chdir("/var/www/skald")

from skald import app as application